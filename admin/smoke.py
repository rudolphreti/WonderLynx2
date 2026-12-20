"""Run the built admin UI against local fixtures. Never send live API requests."""

from playwright.sync_api import sync_playwright, expect
from pathlib import Path
import json, time, base64
import sys, shutil, re
from urllib.parse import urlparse, parse_qs
path = Path(sys.argv[1] if len(sys.argv) > 1 else 'WonderLynx2-Admin.html').resolve()
hosted = path.is_dir()
assert (path / 'admin/index.html' if hosted else path).is_file(), path
base = 'http://127.0.0.1:3917/WonderLynx2/'
topics = ['Ausflüge', 'Kreativität', 'Musik', 'Bewegung', 'Natur', 'IT/Technologie', 'Gesellschaft']
project = 'https://zthyzpbkqeapkgmmhitb.supabase.co'
errors = []
calls = []
authorized = False
admin_unavailable = False
grants = []
public_queries = []
patches = []
extras = []
rejected = set()
uid = '11111111-2222-4333-a444-555555555555'

def b64(v):
    return base64.urlsafe_b64encode(json.dumps(v).encode()).decode().strip('=')
jwt = b64(dict(alg='HS256', typ='JWT')) + '.' + b64(dict(sub=uid, exp=int(time.time()) + 3600, role='authenticated')) + '.c2FtcGxl'
note = None
sample = dict(id=uid, title='Testprojekt', description='Beschreibung', ref='WL-001', tags=['Test'], grades=[], seasons=[], subjects=[], topic='art', visibility='draft', trial_status='unknown', readiness='unknown', images=['WL-001.webp'], safety=None, materials=None, steps=None, benefits=None)

tool_id = '11220000-1122-4123-a222-555555555555'
tool = dict(id=tool_id,name='Karten',label='Karten öffnen',url='https://example.org/',status='active',revision=0)
sample['app_ids'] = []
sample['edit_version'] = 0

def mock(route):
    global note, sample
    req = route.request
    if hosted and req.url.startswith(base):
        name = req.url[len(base):].split('?')[0]
        if name.endswith('/') or not name:
            name += 'index.html'
        file = (path / name).resolve()
        assert file.is_relative_to(path) and file.is_file(), name
        return route.fulfill(path=file)
    if req.url == base:
        return route.fulfill(path=path, content_type='text/html')
    assert req.url.startswith(project + '/')
    assert 'Notatka' not in req.url and 'Beschreibung' not in req.url
    url = req.url.split('?')[0].split(project)[1]
    params = parse_qs(urlparse(req.url).query)
    hdr = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS'}
    if req.method == 'OPTIONS':
        return route.fulfill(status=204, headers=hdr)
    if url == '/rest/v1/wl_activities' and 'authorization' not in req.headers:
        assert req.method == 'GET' and req.headers.get('apikey', '').startswith('sb_publishable_')
        assert params['visibility'] == ['eq.published']
        fields = params['select'][0].split(',')
        assert not set(fields).intersection({'*','readiness','trial_status','body'})
        public_queries.append(req.url)
        published = [{k: sample.get(k) for k in fields}] if sample['visibility'] == 'published' else []
        return route.fulfill(json=published, headers=hdr)
    if url == '/rest/v1/wl_apps':
        if 'authorization' not in req.headers:
            assert params['status']==['eq.active']
            return route.fulfill(json=[tool] if tool['status']=='active' else [],headers=hdr)
        assert authorized
        if req.method=='PATCH':
            assert params['revision']==['eq.'+str(tool['revision'])]
            tool.update(req.post_data_json)
            return route.fulfill(json=tool,headers=hdr)
        return route.fulfill(json=[tool],headers=hdr)
    if url == '/rest/v1/wl_drive_resources':
        assert authorized and req.headers.get('authorization') == 'Bearer ' + jwt
        assert req.method == 'GET' and 'activity_id' in params
        rows = [dict(drive_id='sample-file-123',activity_id=sample['id'],label='Testdatei.pdf',
                     folder='Test',kind='PDF',caption='Arbeitsmaterial',position=1,revision=0)]
        return route.fulfill(json=rows if params['activity_id'] == ['eq.' + sample['id']] else [], headers=hdr)
    calls.append((req.method,url))
    if url == '/auth/v1/token':
        grants.append(params['grant_type'][0])
        obj = dict(access_token=jwt, refresh_token='simulated', expires_in=3600, token_type='bearer', user=dict(id=uid, email='user@example.test'))
    elif url == '/auth/v1/logout':
        return route.fulfill(status=204, headers=hdr)
    elif url == '/rest/v1/wl_admins':
        if admin_unavailable:
            return route.fulfill(status=400,json=dict(code='unavailable'),headers=hdr)
        obj = [dict(user_id=uid)] if authorized else []
    elif url == '/rest/v1/wl_activities':
        assert authorized
        assert not {'*','readiness','trial_status'}.intersection(params['select'][0].split(','))
        records = [sample, *extras]
        by_id = params.get('id', [''])[0].removeprefix('eq.')
        record = next((r for r in records if r['id'] == by_id), None)
        if req.method == 'PATCH':
            changes = req.post_data_json
            assert not {'readiness', 'trial_status'}.intersection(changes)
            assert record and params['visibility'] == ['eq.' + record['visibility']]
            patches.append((by_id,changes))
            if by_id in rejected:
                return route.fulfill(status=403,json=dict(code='42501',message='denied'),headers=hdr)
            if 'edit_version' in record:
                assert params.get('edit_version') == ['eq.' + str(record['edit_version'])]
                record['edit_version'] += 1
            elif 'tags' in changes:
                literal = 'eq.{' + ','.join(json.dumps(t, ensure_ascii=False) for t in record['tags']) + '}'
                if params.get('tags') != [literal]:
                    return route.fulfill(status=406,json=dict(code='PGRST116',message='conflict'),headers=hdr)
            record.update(changes)
        obj = record if by_id else records
    elif url == '/rest/v1/wl_notes':
        if req.method != 'GET':
            note = req.post_data_json['body']
            obj = dict(activity_id=uid)
        else:
            obj = [] if note is None else dict(body=note) if 'pgrst.object' in req.headers.get('accept', '') else [dict(body=note)]
    else:
        raise ValueError(url)
    route.fulfill(json=obj, headers=hdr)


with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=shutil.which('chromium'))
    p = b.new_context().new_page()
    p.set_viewport_size(dict(width=1200, height=820))
    p.set_default_timeout(4000)
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('console', lambda msg: print(msg.text[:170]) if msg.type == 'error' else None)
    p.route('**/*', mock)
    unexpected_dialogs = []
    def unexpected_dialog(dialog):
        unexpected_dialogs.append(dialog.message)
        dialog.dismiss()
    p.on('dialog', unexpected_dialog)
    p.goto(base)
    q = p.locator
    if hosted:
        expect(q('#empty h3')).to_contain_text('Noch keine')
        expect(q('.activity-card')).to_have_count(0)
        assert public_queries and not (path / 'data.json').exists()
        p.evaluate('document.fonts.ready')
        for width in [1280, 875, 721, 390, 320]:
            p.set_viewport_size(dict(width=width, height=844))
            expect(q('.admin-link')).to_be_visible()
            assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
        expect(q('.theme-picker select')).to_have_value('system')
        p.emulate_media(color_scheme='dark')
        expect(q('html')).to_have_attribute('data-theme','dark')
        q('.theme-picker select').select_option('light')
        expect(q('html')).to_have_attribute('data-theme','light')
        p.goto(base + 'ankeruhr/#quiz')
        expect(q('.theme-picker select')).to_have_value('light')
        q('.theme-picker select').select_option('system')
        expect(q('html')).to_have_attribute('data-theme','dark')
        expect(q('main > section')).to_have_count(4)
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
        q('#listen').click()
        expect(q('#answers')).to_be_visible()
        answer = p.evaluate('target')
        q('[data-answer]').nth((answer + 1) % 3).click()
        expect(q('#next')).to_be_hidden()
        q('[data-answer]').nth(answer).click()
        expect(q('#feedback')).to_contain_text('Genau')
        q('#next').click()
        assert p.evaluate('target') != answer
        q('nav > a').click()
        expect(p).to_have_url(base)
        q('.admin-link').click()
        expect(p).to_have_url(base + 'admin/')
        expect(q('#login')).to_be_visible()
        expect(q('#demo, #examples, .card')).to_have_count(0)
        expect(q('#dashboard')).to_be_hidden()
        assert not calls, calls
        expect(q('#catalog-back')).to_have_accessible_name('Zurück zum Katalog')
        q('#catalog-back').click()
        expect(p).to_have_url(base)
        q('.admin-link').click()
        p.set_viewport_size(dict(width=390, height=844))
        print('Pages navigation passed')
    else:
        q('#demo').click()
        expect(q('.card')).to_have_count(128)
        expect(q('#by-topic option')).to_have_text(['Alle', *topics])
        expect(q('[name=topic] option')).to_have_text(['Auswählen …', *topics])
        expect(q('thead th')).to_have_text(['Projekt','Sichtbarkeit','Klassen'])
        p.evaluate('window.scrollTo(0,1200)')
        assert abs(q('thead th').first.bounding_box()['y']) < 1
        p.evaluate('window.scrollTo(0,0)')
        p.set_viewport_size(dict(width=390, height=844))
        q('#search').fill('WL-110')
        expect(q('.card')).to_have_count(1)
        expect(q('.card')).to_contain_text('Täuschungsdrache')
        assert q('.card img').evaluate('el => el.decode().then(() => el.naturalWidth)') > 0
        q('#search').fill('')
        q('#by-tag').select_option('Experiment')
        expect(q('.card')).to_have_count(17)
        q('#by-tag').select_option('')
        q('#search').fill('Experiment')
        assert q('.card').count() >= 17
        q('.card').first.click()
        assert p.evaluate("document.querySelector('#editor').scrollWidth<=document.querySelector('#editor').clientWidth")
        q('[name=visibility]').select_option('published')
        expect(q('#save')).to_have_text('In Tabelle übernehmen')
        q('#save').click()
        expect(q('#result')).to_contain_text('Tabelle')
        q('#body').fill('Notatka')
        q('#save-note').click()
        q('#close').click()
        expect(q('#batch-count')).to_have_text('Geänderte Projekte: 1')
        q('#commit').click()
        expect(q('#batch')).to_be_hidden()
        q('#stats button').nth(2).click()
        expect(q('.card')).to_have_count(1)
        q('.card').click()
        expect(q('#body')).to_have_value('Notatka')
        q('#close').click()
        q('#new').click()
        q('[name=title]').fill('Boot')
        q('[name=description]').fill(' ')
        q('[name=topic]').select_option('art')
        q('#save').click()
        expect(q('#result')).to_contain_text('Beschreibung')
        q('[name=description]').fill('Beschreibung')
        q('#save').click()
        q('#close').click()
        q('#reset').click()
        expect(q('.card')).to_have_count(129)
        q('#search').fill('WL-109')
        expect(q('.card')).to_contain_text('Interessenwolke')
        q('.card').click()
        q('#editor-seasons input[value=Herbst]').check()
        q('#editor-subjects input[value=Mathematik]').check()
        q('#save').click()
        expect(q('#result')).to_contain_text('gespeichert')
        q('#close').click()
        q('.card').click()
        expect(q('#editor-seasons input[value=Herbst]')).to_be_checked()
        expect(q('#editor-subjects input[value=Mathematik]')).to_be_checked()
        expect(q('[name=tags]')).not_to_have_value(re.compile('.*(Herbst|Mathematik).*'))
        q('#close').click()
        q('#reset').click()
        q('#by-topic').select_option('trips')
        expect(q('#trip-filters')).to_be_visible()
        q('#new').click()
        expect(q('#trip-fields')).to_be_visible()
        q('[name=title]').fill('Ausflug zum See')
        q('[name=description]').fill('Was schwimmt im See?')
        q('#trip-fields [name=km]').fill('2.5')
        q('#trip-fields [name=cost]').select_option('paid')
        q('#trip-fields [name=transfers]').fill('0')
        q('#trip-fields [name=min]').fill('25')
        q('#trip-fields [name=max]').fill('20')
        q('#save').click()
        expect(q('#result')).to_contain_text('maximale Anfahrtszeit')
        q('#trip-fields [name=max]').fill('30')
        q('#save').click()
        q('#close').click()
        q('#trip-filters [name=transfers]').select_option('0')
        expect(q('.card')).to_have_count(1)
        expect(q('.card')).to_contain_text('2,5 km Luftlinie')
        q('.card').click()
        expect(q('#trip-fields [name=transfers]')).to_have_value('0')
        expect(q('#trip-fields [name=cost]')).to_have_value('paid')
        q('#close').click()
        q('#trip-filters [name=km]').select_option('2')
        expect(q('.card')).to_have_count(0)
        q('#reset').click()
        expect(q('#trip-filters')).to_be_hidden()
        q('#logout').click()
        assert not calls, calls
        print('Demo passed', errors)

    def login():
        q('#email').fill('user@example.test')
        q('#password').fill('synthetic')
        q('#login button').first.click()

    login()
    expect(q('#login-error')).to_contain_text('Administratorrechte')
    assert not any(('wl_activities' in x[1] for x in calls))
    authorized = True
    login()
    expect(q('.card')).to_have_count(1)
    if hosted:
        # Reload and a new browser context with only persistent storage must both
        # recheck membership, with no password submission.
        membership = ('GET','/rest/v1/wl_admins')
        checks_before = calls.count(membership)
        password_logins = grants.count('password')
        p.reload()
        expect(q('.card')).to_have_count(1)
        assert calls.count(membership) == checks_before + 1
        state = p.context.storage_state()
        assert 'synthetic' not in json.dumps(state)
        stored = next(x for origin in state['origins'] for x in origin['localStorage']
                      if x['name'] == 'wonderlynx2-admin-session')
        stored['value'] = json.dumps(dict(json.loads(stored['value']),expires_at=1))
        reopened = b.new_context(storage_state=state)
        restored = reopened.new_page()
        restored.route('**/*',mock)
        restored.goto(base+'admin/')
        expect(restored.locator('.card')).to_have_count(1)
        assert grants[-1] == 'refresh_token'
        assert calls.count(membership) == checks_before + 2
        admin_unavailable = True
        restored.reload()
        expect(restored.locator('#retry-session')).to_be_visible()
        expect(restored.locator('#dashboard')).to_be_hidden()
        admin_unavailable = False
        restored.locator('#retry-session').click()
        expect(restored.locator('.card')).to_have_count(1)
        authorized = False
        restored.reload()
        expect(restored.locator('#login-error')).to_contain_text('Administratorrechte')
        expect(restored.locator('#dashboard')).to_be_hidden()
        authorized = True
        reopened.close()
        assert grants.count('password') == password_logins
        expect(q('.card img')).to_have_attribute('src', '../images/WL-001.webp')
        assert q('.card img').evaluate('image => image.decode().then(() => image.naturalWidth > 0)')
    expect(q('#cards tr input[type=checkbox]')).to_have_count(4)
    for width in [1200, 975, 800, 390, 320]:
        p.set_viewport_size(dict(width=width,height=844))
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
    p.set_viewport_size(dict(width=1200,height=820))
    expect(q('html')).to_have_attribute('lang','de-AT')
    expect(q('thead th')).to_have_text(['Projekt','Sichtbarkeit','Klassen'])
    expect(q('[name=readiness], [name=trial_status], #documents, [id^=by-trial], #by-readiness')).to_have_count(0)
    p.set_viewport_size(dict(width=320,height=700))
    q('#apps').click()
    q('#app-rows button').first.click()
    assert q('#library').evaluate('el => el.scrollWidth <= el.clientWidth')
    q('#app-form [name=url]').fill('http://bad.example')
    q('#save-app').click()
    expect(q('#app-result')).to_contain_text('HTTPS')
    q('#app-form [name=url]').fill('https://example.org/karte')
    q('#save-app').click()
    expect(q('#app-list')).to_be_visible()
    assert tool['revision']==1
    q('#library .exit').click()
    q('.card').click()
    expect(q('#sources, #sources-open, #sources-card')).to_have_count(0)
    expect(q('label:has([name=description]) + #card-files a')).to_have_attribute('href','https://drive.google.com/file/d/sample-file-123/view')
    q('.move-file').click()
    expect(q('.file-actions select')).to_be_visible()
    q('.file-actions button').last.click()
    q('#choose-app').select_option(tool_id)
    expect(q('#chosen-apps a')).to_have_attribute('href','https://example.org/karte')
    expect(q('#save')).to_have_text('In Tabelle übernehmen')
    q('#save').click()
    q('#close').click()
    assert sample['app_ids']==[]
    q('#commit').click()
    expect(q('#refresh')).to_be_enabled()
    assert sample['app_ids']==[tool_id]
    q('.card').click()
    q('#chosen-apps button').first.click()
    q('#save').click()
    q('#close').click()
    q('#discard').click()
    assert sample['app_ids']==[tool_id]
    patches.clear()
    p.set_viewport_size(dict(width=1200,height=820))
    visibility = q('#cards [data-field=visibility]')
    visibility.select_option('published')
    expect(visibility).to_have_value('published')
    expect(q('#batch-impact')).to_contain_text('Zur Veröffentlichung: 1')
    expect(q('#refresh')).to_be_disabled()
    expect(q('#stats button').last.locator('b')).to_have_text('0')
    visibility.select_option('draft')
    expect(q('#batch')).to_be_hidden()
    visibility.select_option('published')
    q('.card').click()
    expect(q('[name=visibility]')).to_have_value('published')
    q('#editor-grades input').first.check()
    expect(q('#save')).to_have_text('In Tabelle übernehmen')
    q('#save').click()
    expect(q('#result')).to_contain_text('Tabelle')
    q('#close').click()
    expect(q('#cards input').first).to_be_checked()
    assert sample['visibility'] == 'draft' and not patches and not unexpected_dialogs
    q('#discard').click()
    expect(visibility).to_have_value('draft')
    expect(q('#cards input').first).not_to_be_checked()
    q('.card').click()
    q('[name=description]').fill('Beschreibung 2')
    for value,group in [('Winter','Jahreszeiten'),('Mathematik','Schulfächer'),('2. Klasse','Klassen')]:
        q('[name=tags]').fill(value)
        q('#save').click()
        expect(q('#result')).to_contain_text(group)
    q('#editor-seasons input[value=Sommer]').check()
    q('#editor-subjects input[value=Sachunterricht]').check()
    q('#editor-subjects input[value=Mathematik]').check()
    q('[name=tags]').fill('Physik, Experiment')
    q('#save').click()
    expect(q('#result')).to_contain_text('gespeichert')
    q('#body').fill('Notatka')
    q('#save-note').click()
    expect(q('#note-result')).to_contain_text('gespeichert')
    assert note == 'Notatka'
    assert sample['description'] == 'Beschreibung 2' and sample['tags'] == ['Physik', 'Experiment']
    assert sample['seasons'] == ['Sommer'] and sample['subjects'] == ['Mathematik','Sachunterricht']
    q('#close').click()
    expect(q('#by-tag option')).to_have_text(['Alle','Experiment','Physik'])
    for selector,values in [('#by-season',['Winter','Sommer']),('#by-subject',['Musik','Sachunterricht'])]:
        q(selector).select_option(values[0])
        expect(q('.card')).to_have_count(0)
        q(selector).select_option(values[1])
        expect(q('.card')).to_have_count(1)
    q('#reset').click()
    checks = q('#cards input[type=checkbox]')
    checks.nth(0).check()
    checks.nth(2).check()
    expect(q('#batch-count')).to_have_text('Geänderte Projekte: 1')
    assert sample['readiness']=='unknown' and sample['tags']==['Physik','Experiment']
    before = len(patches)
    q('#commit').click()
    expect(q('#refresh')).to_be_enabled()
    assert len(patches)==before+1
    assert sample['tags']==['Physik','Experiment'] and sample['grades']==[1,3]
    assert patches[-1][1] == {'grades':[1,3]}
    assert sample['readiness']=='unknown' and sample['trial_status']=='unknown'
    expect(q('#stats button').nth(1).locator('b')).to_have_text('1')
    expect(q('#stats button').nth(2).locator('b')).to_have_text('0')
    expect(q('#editor')).to_be_hidden()
    q('#by-grade').select_option('2')
    expect(q('.card')).to_have_count(0)
    q('#by-grade').select_option('3')
    expect(q('.card')).to_have_count(1)
    q('#reset').click()
    q('#refresh').click()
    expect(q('#refresh')).to_be_enabled()
    expect(checks.nth(0)).to_be_checked()
    expect(checks.nth(2)).to_be_checked()
    q('.card').click()
    expect(q('#editor-grades input').nth(0)).to_be_checked()
    expect(q('[name=tags]')).to_have_value('Physik, Experiment')
    q('#editor-grades input').nth(1).check()
    q('#save').click()
    expect(q('#result')).to_contain_text('Tabelle')
    q('#close').click()
    q('#commit').click()
    expect(q('#batch')).to_be_hidden()
    q('.card').click()
    expect(q('#body')).to_have_value('Notatka')
    q('#body').fill('Notatka 2')
    q('#save-note').click()
    expect(q('#note-result')).to_contain_text('gespeichert')
    assert note == 'Notatka 2'
    q('[name=title]').fill('Change')
    sample['title'] = 'Someone else'
    q('#save').click()
    expect(q('#result')).to_contain_text('Nicht gespeichert')
    p.remove_listener('dialog',unexpected_dialog)
    p.once('dialog', lambda d: d.accept())
    q('#close').click()
    p.on('dialog',unexpected_dialog)
    expect(checks.nth(1)).to_be_checked()
    sample['grades'].remove(2)
    sample['edit_version'] += 1
    checks.nth(3).check()
    q('#commit').click()
    expect(q('#save-status')).to_contain_text('Nicht gespeichert')
    expect(checks.nth(3)).to_be_checked()
    expect(q('.row-error')).to_contain_text('Klicke auf den Titel')
    q('.card').click()
    expect(q('#versions')).to_contain_text('Klassen')
    q('#use-current').click()
    q('#close').click()
    expect(q('#batch')).to_be_hidden()
    expect(checks.nth(3)).not_to_be_checked()
    assert 2 not in sample['grades']
    checks.nth(1).check()
    sample['tags'].extend(['Natur','Spiel'])
    sample['edit_version'] += 1
    q('#commit').click()
    expect(q('#batch')).to_be_hidden()
    assert 'Natur' in sample['tags'] and 2 in sample['grades']
    q('#refresh').click()
    expect(q('#refresh')).to_be_enabled()
    if hosted:
        public = p.context.new_page()
        public.route('**/*', mock)
        public.goto(base)
        expect(public.locator('#empty h3')).to_contain_text('Noch keine')
    visibility.select_option('published')
    assert sample['visibility']=='draft' and not unexpected_dialogs
    q('#commit').click()
    expect(q('#refresh')).to_be_enabled()
    assert sample['visibility']=='published'
    public_stat = q('#stats button').filter(has_text='Öffentlich')
    expect(public_stat.locator('b')).to_have_text('1')
    public_stat.click()
    expect(q('#by-visibility')).to_have_value('published')
    if hosted:
        expect(public.locator('.activity-card')).to_have_count(1)
        expect(public.locator('#topics button')).to_have_text(['Alle', *topics[1:]])
        expect(public.locator('#saved, .heart, #sort')).to_have_count(0)
        public.locator('#trips').click()
        expect(public.locator('#trip-options')).to_be_visible()
        expect(public.locator('#topics')).to_be_hidden()
        expect(public.locator('.activity-card')).to_have_count(0)
        public.locator('#school').click()
        expect(public.locator('.activity-card')).to_have_count(1)
        for mode in ['list', 'grid']:
            public.locator('#' + mode).click()
            expect(public.locator('.activity-card')).not_to_contain_text('Klasse')
        public.locator('#filter').click()
        expect(public.locator('#tags')).not_to_contain_text(re.compile(r'\d\. Klasse|Sommer|Mathematik|Sachunterricht'))
        public.locator('#subject-options [value=Mathematik]').click()
        public.locator('#season-options [value=Sommer]').click()
        expect(public.locator('#apply')).to_contain_text('1 Treffer')
        public.locator('#grade-options button[value="1"]').click()
        expect(public.locator('#grade-options button[value="1"]')).to_have_attribute('aria-pressed','true')
        # Resize the open picker. Each initial stays with its tags in one column.
        for width, columns in [(1280, 4), (768, 2), (320, 1)]:
            public.set_viewport_size(dict(width=width, height=568))
            box = public.locator('#filters').bounding_box()
            assert box['x'] == box['y'] == 0 and box['width'] == width and box['height'] == 568
            tags = public.locator('#tags')
            assert tags.evaluate('el => el.scrollWidth <= el.clientWidth'), width
            groups = tags.locator('.tag-group')
            assert groups.evaluate_all('gs => gs.every(g => g.getClientRects().length === 1)')
            assert groups.evaluate_all('gs => new Set(gs.map(g => Math.round(g.getBoundingClientRect().left))).size') == columns, width
        public.locator('#tags button').filter(has_text='Physik (1)').click()
        expect(public.locator('#chosen-tags button')).to_have_text('Physik (1)')
        assert public.locator('#chosen-tags').evaluate('el => el.clientHeight >= 40 && el.scrollWidth <= el.clientWidth')
        public.locator('#tag-search').fill('ohnetreffer')
        expect(public.locator('#tags h4')).to_have_count(0)
        public.locator('#chosen-tags button').click()
        expect(public.locator('#tags h4')).not_to_have_count(0)
        public.locator('#cancel-filters').click()
        public.locator('.activity-card a').click()
        expect(public.locator('#detail .links')).not_to_contain_text(re.compile('Klasse|Sommer|Mathematik|Sachunterricht'))
        expect(public.locator('#detail .classifications')).to_contain_text('Sommer')
        expect(public.locator('#detail .classifications')).to_contain_text('Sachunterricht')
        expect(public.locator('#detail .grade-line')).to_have_text('1. Klasse · 2. Klasse · 3. Klasse')
        expect(public.locator('#detail')).to_contain_text('Beschreibung 2')
        expect(public.locator('body')).not_to_contain_text('Notatka')
        expect(public.locator('#detail .attachments a')).to_have_attribute('href','https://drive.google.com/file/d/sample-file-123/view')
        expect(public.locator('#detail .attachments .move-file')).to_have_count(0)
        expect(public.locator('.resources a')).to_have_attribute('href','https://example.org/karte')
        expect(public.locator('.resources a')).to_have_attribute('rel','noopener noreferrer')
    # A stale public card can already contain our requested title. Keep all
    # unrelated concurrent edits and never send a redundant update.
    q('.card').click()
    expect(q('#save')).to_have_text('Speichern und veröffentlichen')
    before = len(patches)
    sample.update(title='ANTON', steps='Neu', edit_version=sample['edit_version']+1)
    q('[name=title]').fill('ANTON')
    q('#save').click()
    expect(q('#result')).to_contain_text('gespeichert')
    expect(q('[name=steps]')).to_have_value('Neu')
    assert len(patches) == before
    sample.update(description='Externer Text', edit_version=sample['edit_version']+1)
    q('[name=description]').fill('Mein Text')
    q('[name=materials]').fill('Papier')
    q('#body').fill('Niezapisana notatka')
    q('#save').click()
    expect(q('#versions')).to_contain_text('Externer Text')
    expect(q('#versions')).to_contain_text('Mein Text')
    assert len(patches) == before
    q('#use-current').click()
    expect(q('[name=description]')).to_have_value('Externer Text')
    expect(q('[name=materials]')).to_have_value('Papier')
    expect(q('#body')).to_have_value('Niezapisana notatka')
    q('#body').fill('Notatka 2')
    sample.update(materials='Holz', edit_version=sample['edit_version']+1)
    q('#save').click()
    q('#keep-local').click()
    expect(q('[name=materials]')).to_have_value('Papier')
    assert len(patches)==before
    q('#save').click()
    expect(q('#result')).to_contain_text('gespeichert')
    assert patches[-1]==(uid,dict(materials='Papier'))
    assert sample['description']=='Externer Text' and sample['visibility']=='published'
    q('#close').click()
    visibility.select_option('archived')
    expect(q('#batch-impact')).to_contain_text('Aus dem Katalog entfernen: 1')
    assert sample['visibility']=='published'
    q('#commit').click()
    expect(q('#refresh')).to_be_enabled()
    assert sample['visibility']=='archived'
    expect(public_stat.locator('b')).to_have_text('0')
    expect(q('#cards tr')).to_have_count(0)
    if hosted:
        expect(public.locator('.activity-card')).to_have_count(0)
        expect(public.locator('#detail')).to_be_hidden()
        public.close()
    # Verify a multi-row batch survives filtering, partial failure and retry.
    extra_id = '99999999-2222-4333-a444-555555555555'
    extras.append(dict(sample, id=extra_id, title='Zweite Idee', ref='WL-002', visibility='draft'))
    q('#reset').click()
    q('#refresh').click()
    expect(q('#cards tr')).to_have_count(2)
    before = len(patches)
    for i in [0,1]:
        visibility.nth(i).select_option('published')
    expect(q('#batch-count')).to_have_text('Geänderte Projekte: 2')
    expect(q('#batch-impact')).to_contain_text('Zur Veröffentlichung: 2')
    q('#search').fill('WL-002')
    expect(q('#cards tr')).to_have_count(1)
    expect(q('#batch-impact')).to_contain_text('Ausgeblendet: 1')
    q('#review').click()
    expect(q('#cards tr')).to_have_count(2)
    expect(q('#cards tr.changed')).to_have_count(2)
    for width in [1200, 390, 320]:
        p.set_viewport_size(dict(width=width,height=820))
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
        box = q('#commit').bounding_box()
        assert 0 < box['x'] and box['x']+box['width'] <= width and box['y']+box['height'] <= 820
    q('#review').click()
    expect(q('#cards tr')).to_have_count(1)
    assert len(patches)==before and not unexpected_dialogs
    rejected.add(extra_id)
    q('#commit').click()
    expect(q('#commit')).to_have_text('Erneut speichern')
    expect(q('#batch-count')).to_have_text('Geänderte Projekte: 1')
    expect(q('#cards tr.failed')).to_have_count(1)
    assert sample['visibility']=='published' and extras[0]['visibility']=='draft'
    assert len(patches)==before+2
    rejected.clear()
    q('#commit').click()
    expect(q('#batch')).to_be_hidden()
    assert len(patches)==before+3
    assert patches[-1] == (extra_id,dict(visibility='published'))
    assert extras[0]['visibility']=='published' and not unexpected_dialogs
    expect(public_stat.locator('b')).to_have_text('2')
    if hosted:
        other = p.context.new_page()
        other.route('**/*',mock)
        other.goto(base+'admin/')
        expect(other.locator('#dashboard')).to_be_visible()
    q('#logout').click()
    expect(q('#login button').first).to_be_enabled()
    if hosted:
        expect(other.locator('#login')).to_be_visible()
        expect(other.locator('#dashboard')).to_be_hidden()
        other.close()
        p.reload()
        expect(q('#login')).to_be_visible()
        expect(q('#dashboard')).to_be_hidden()
        assert grants.count('password') == password_logins
    assert not errors, errors
    print('Auth mock passed', calls)
    b.close()
