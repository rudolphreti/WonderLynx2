"""Run the built admin UI against local fixtures. Never send live API requests."""

from playwright.sync_api import sync_playwright, expect
from pathlib import Path
import json, time, base64
import sys, shutil
path = Path(sys.argv[1] if len(sys.argv) > 1 else 'WonderLynx2-Admin.html').resolve()
hosted = path.is_dir()
assert (path / 'admin/index.html' if hosted else path).is_file(), path
base = 'http://127.0.0.1:3917/WonderLynx2/'
project = 'https://zthyzpbkqeapkgmmhitb.supabase.co'
errors = []
calls = []
authorized = False
uid = '11111111-2222-4333-a444-555555555555'

def b64(v):
    return base64.urlsafe_b64encode(json.dumps(v).encode()).decode().strip('=')
jwt = b64(dict(alg='HS256', typ='JWT')) + '.' + b64(dict(sub=uid, exp=int(time.time()) + 3600, role='authenticated')) + '.c2FtcGxl'
note = None
sample = dict(id=uid, title='Testprojekt', description='Beschreibung', ref='WL-001', tags=['Test'], topic='art', visibility='draft', trial_status='unknown', readiness='unknown', images=['WL-001.webp'], safety=None, materials=None, steps=None, benefits=None)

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
    calls.append((req.method, url))
    hdr = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS'}
    if req.method == 'OPTIONS':
        return route.fulfill(status=204, headers=hdr)
    if url == '/auth/v1/token':
        obj = dict(access_token=jwt, refresh_token='simulated', expires_in=3600, token_type='bearer', user=dict(id=uid, email='user@example.test'))
    elif url == '/auth/v1/logout':
        return route.fulfill(status=204, headers=hdr)
    elif url == '/rest/v1/wl_admins':
        obj = [dict(user_id=uid)] if authorized else []
    elif url == '/rest/v1/wl_activities':
        assert authorized
        if req.method == 'PATCH':
            sample.update(req.post_data_json)
        obj = sample if 'id=eq.' in req.url else [sample]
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
    p = b.new_page(viewport=dict(width=1200, height=820))
    p.set_default_timeout(4000)
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('console', lambda msg: print(msg.text[:170]) if msg.type == 'error' else None)
    p.route('**/*', mock)
    p.goto(base)
    q = p.locator
    if hosted:
        expect(q('.activity-card')).to_have_count(124)
        p.evaluate('document.fonts.ready')
        for width in [1280, 875, 721, 390, 320]:
            p.set_viewport_size(dict(width=width, height=844))
            expect(q('.admin-link')).to_be_visible()
            assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
        q('.admin-link').click()
        expect(p).to_have_url(base + 'admin/')
        expect(q('#login')).to_be_visible()
        expect(q('#demo, #examples, .card')).to_have_count(0)
        expect(q('#dashboard')).to_be_hidden()
        assert not calls, calls
        q('#login a').click()
        expect(p).to_have_url(base)
        q('.admin-link').click()
        p.set_viewport_size(dict(width=390, height=844))
        print('Pages navigation passed')
    else:
        q('#demo').click()
        expect(q('.card')).to_have_count(122)
        p.set_viewport_size(dict(width=390, height=844))
        q('#by-tag').select_option('Experiment')
        expect(q('.card')).to_have_count(17)
        q('#by-tag').select_option('')
        q('#search').fill('Experiment')
        assert q('.card').count() >= 17
        q('.card').first.click()
        assert p.evaluate("document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth")
        q('[name=readiness]').select_option('ready')
        q('[name=trial_status]').select_option('tried')
        q('#save').click()
        expect(q('#result')).to_contain_text('demo')
        q('#body').fill('Notatka')
        q('#save-note').click()
        q('#close').click()
        q('#stats button').nth(1).click()
        expect(q('.card')).to_have_count(1)
        q('.card').click()
        expect(q('#body')).to_have_value('Notatka')
        q('#close').click()
        q('#new').click()
        q('[name=title]').fill('Boot')
        q('[name=description]').fill(' ')
        q('[name=topic]').select_option('art')
        q('#save').click()
        expect(q('#result')).to_contain_text('konkretny')
        q('[name=description]').fill('Beschreibung')
        q('#save').click()
        q('#close').click()
        q('#reset').click()
        expect(q('.card')).to_have_count(123)
        q('#logout').click()
        assert not calls, calls
        print('Demo passed', errors)

    def login():
        q('#email').fill('user@example.test')
        q('#password').fill('synthetic')
        q('#login button').first.click()

    login()
    expect(q('#login-error')).to_contain_text('uprawnień')
    assert not any(('wl_activities' in x[1] for x in calls))
    authorized = True
    login()
    expect(q('.card')).to_have_count(1)
    if hosted:
        expect(q('.card img')).to_have_attribute('src', '../images/WL-001.webp')
        assert q('.card img').evaluate('image => image.decode().then(() => image.naturalWidth > 0)')
    q('.card').click()
    q('[name=visibility]').select_option('published')
    p.once('dialog', lambda d: d.dismiss())
    q('#save').click()
    assert sample['visibility'] == 'draft' and (not any((m == 'PATCH' for m, url in calls)))
    q('[name=visibility]').select_option('draft')
    q('[name=description]').fill('Beschreibung 2')
    q('[name=tags]').fill('Physik, Experiment')
    q('#save').click()
    expect(q('#result')).to_contain_text('zapisany')
    q('#body').fill('Notatka')
    q('#save-note').click()
    expect(q('#note-result')).to_contain_text('Zapisano')
    assert note == 'Notatka'
    assert sample['description'] == 'Beschreibung 2' and sample['tags'] == ['Physik', 'Experiment']
    q('#close').click()
    q('.card').click()
    expect(q('#body')).to_have_value('Notatka')
    q('#body').fill('Notatka 2')
    q('#save-note').click()
    expect(q('#note-result')).to_contain_text('Zapisano')
    assert note == 'Notatka 2'
    q('[name=title]').fill('Change')
    sample['title'] = 'Someone else'
    q('#save').click()
    expect(q('#result')).to_contain_text('Nie zapisano')
    p.once('dialog', lambda d: d.accept())
    q('#close').click()
    q('#logout').click()
    expect(q('#login button').first).to_be_enabled()
    assert not errors, errors
    print('Auth mock passed', calls)
    b.close()
