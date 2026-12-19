# Panel WonderLynx2

Na [GitHub Pages](https://rudolphreti.github.io/WonderLynx2/admin/) panel wymaga zalogowania. Wersja internetowa nie zawiera danych demonstracyjnych. Pobiera listę projektów po sprawdzeniu roli administratora. Ilustracje ładuje z katalogu `../images/`.

Po pierwszym logowaniu panel na GitHub Pages przywraca sesję w tym samym profilu przeglądarki również po jej zamknięciu. Supabase odświeża sesję automatycznie. Panel sprawdza uprawnienia w bazie przy każdym otwarciu. Jeśli połączenie zostanie przerwane, użyj **Spróbuj ponownie bez hasła**. Po wygaśnięciu lub unieważnieniu sesji, wyczyszczeniu danych witryny albo zakończeniu sesji prywatnej trzeba się zalogować ponownie.

Na współdzielonym komputerze po zapisaniu zmian wybierz **Wyloguj**. To zamyka sesję we wszystkich kartach tego profilu. Przeglądarka przechowuje tokeny sesji w pamięci lokalnej witryny pod osobnym kluczem. Wszystkie strony w domenie `rudolphreti.github.io` mają dostęp do tej samej pamięci, więc publikuj tam tylko zaufany kod. Aplikacja nie zapisuje hasła.

## Zarządzanie projektami

W kolumnach **Gotowość**, **Próba z grupą**, **Widoczność** i **Klasy** możesz poprawić wiele projektów przed zapisem. Zmiany pozostają w pamięci bieżącej karty. Filtry i liczniki na górze dotyczą zapisanych danych. Zmiana filtra zachowuje wszystkie poprawki.

Dolny pasek pokazuje liczbę zmienionych projektów oraz planowane publikacje i wycofania. **Pokaż zmiany** wyświetla wszystkie poprawione wiersze, także ukryte przez filtry. Możesz cofnąć zmiany w pojedynczym wierszu lub we wszystkich naraz.

**Zatwierdź zmiany** zapisuje wszystkie poprawione projekty, również te poza bieżącym widokiem. Każdy projekt jest zapisywany oddzielnie. W razie częściowego niepowodzenia poprawnie zapisane zmiany zostają w bazie, a **Ponów zapis** dotyczy tylko pozostałych wierszy.

Tytuł i miniatura otwierają formularz. Jeśli zmienisz status lub klasy istniejącego projektu albo otworzysz projekt z oczekującymi poprawkami, wybierz **Zastosuj w tabeli**, a następnie zatwierdź zmiany na pasku. Sam opis bez zmian w tabeli, nowe projekty i prywatne notatki mają osobne przyciski zapisu.

Klasy można łączyć dowolnie. Brak zaznaczeń oznacza, że klas jeszcze nie ustalono. Panel przechowuje wybór jako zarezerwowane tagi od `1. Klasse` do `4. Klasse` w kolumnie `tags`. Pozostałe tagi są edytowane osobno. Katalog pokazuje klasy na kartach i pozwala je filtrować. Zmiana klas lub tagów sprawdza poprzedni stan tablicy, aby nie nadpisać równoległej edycji. Jeśli w czasie edycji zmieni się inne pole, panel zachowa obie poprawki. Gdy w bazie jest już taki sam tekst, nie trzeba zapisywać go ponownie.

Jeśli to samo pole ma dwie różne wersje, porównaj je w formularzu. W tabeli kliknij tytuł oznaczonego projektu. Wybierz **Zachowaj moje poprawki** albo **Użyj wersji z bazy**, sprawdź wynik i zapisz formularz lub zatwierdź zmiany w tabeli. Jeżeli w trakcie publikowania zmieniła się treść, przejrzyj kartę i ponownie ustaw widoczność **Publiczny**.

## Wersja lokalna

Otwórz gotowy plik `WonderLynx2-Admin.html` w aktualnej przeglądarce. Demo korzysta z lokalnej kopii 128 projektów i ich ilustracji. Zmiany w demo znikają po wyjściu lub odświeżeniu. Nie umieszczaj prywatnych danych w pliku `data.json`, ponieważ jego zawartość trafia do wersji demonstracyjnej.

W samodzielnym pliku HTML sesja Supabase pozostaje w pamięci do odświeżenia lub zamknięcia strony. Po zalogowaniu panel odczytuje i zmienia dane bezpośrednio w Supabase. Publiczny klucz aplikacji może być w pliku. Klucze tajne i hasła muszą pozostać poza kodem.

Uprawnienia wymuszają polityki RLS na tabelach `wl_admins`, `wl_activities` i `wl_notes` z kroku 01. Zapis ze statusem **Publiczny** udostępnia rekord w API bazy. Notatka pozostaje w osobnej tabeli dostępnej dla administratorów. Katalog na GitHub Pages korzysta bezpośrednio z opublikowanych rekordów.

## Budowanie

W folderze `admin` przy użyciu Node.js 22.18 lub nowszego uruchom

```sh
npm ci
npm run build
```

Wynikowy plik HTML zawiera skrypty, czcionkę i ilustracje. Zawsze buduj plik ponownie po zmianach w skryptach, aby zaktualizować skrót CSP.

Workflow używa `npm run build -- --pages ../_site/admin/index.html` po utworzeniu folderu docelowego. Do katalogu `_site/admin/` trafiają panel, moduł odczytu załączników i skrypt do analizy PDF. Pliki z Dysku i ich indeks pozostają poza wdrożeniem.

## Test przeglądarkowy

Po zbudowaniu uruchom `python3 smoke.py` w środowisku z biblioteką Playwright i Chromium. Możesz też podać ścieżkę do innego pliku wynikowego. Test przechwytuje ruch przeglądarki i symuluje odpowiedzi Supabase. Obejmuje demo, filtry, odmowę dostępu, odwołanie publikacji, edytowanie projektu, zapis notatek i konflikt edycji. Rzeczywiste logowanie wymaga osobnego sprawdzenia na koncie administratora.

Po przygotowaniu całego katalogu Pages uruchom `python3 smoke.py ../_site`, aby przetestować przejście z katalogu do logowania, powrót, brak trybu demonstracyjnego i wyświetlanie miniatur.

## Krok 03 · aplikacje i materiały

Krok 03 wykonuje właściciel w SQL Editor po 01 i 02. Do instalacji służy kompletny plik WonderLynx2-03.sql. Sam plik `supabase/03-apps.sql` zawiera wyłącznie schemat. Przed aktualizacją katalog i edycja projektów działają w dotychczasowym zakresie. W razie pominięcia ręcznie edytowanych pól wynik SQL pokazuje ich numery WL i nazwy w kolumnie `skipped_fields`.

**Aplikacje** pozwalają dodawać i zmieniać publiczny adres HTTPS i niemiecki tekst przycisku. Status „Pomysł” lub „Do sprawdzenia” pozwala zostawić URL pusty. Link staje się publiczny dopiero wtedy, gdy jest aktywny i przypięty do publicznego projektu. Zapis aplikacji od razu dotyczy wszystkich jej powiązań. Żeby wycofać link, przełącz go na „Do sprawdzenia”.

Otwórz projekt i przewiń do sekcji **Powiązane aplikacje i materiały**. Dodawaj przyciski w kolejności wyświetlania. **Odłącz** usuwa powiązanie z konkretnym projektem. Zastosuj w tabeli, a potem zatwierdź cały zestaw zmian. Można wyszukiwać projekty po nazwie przypisanej aplikacji.

## Import prób

1. Na Windows odszukaj w Eksploratorze plików folder z dokumentacją na Dysku Google na komputerze. Wystarczy też zwykły folder lokalny. Dokumenty Google w formacie skrótu .gdoc pobierz jako DOCX, a arkusze .gsheet jako XLSX.
2. W panelu otwórz **Import prób** i wskaż ten folder albo wybrane pliki. Wybierz dokumentację przeprowadzonych zajęć. Katalog pomysłów dałby fałszywe trafienia.
3. Dla każdej propozycji sprawdź nazwę wskazanego pliku i potwierdź w nim realizację zajęć. Zaznacz właściwe wiersze i kliknij **Przenieś do tabeli**. Wybrane zajęcia otrzymają statusy **Wypróbowany** i **Gotowy**. Zaznaczenie próby w tabeli lub formularzu również ustawia gotowość. Nadal możesz ją zmienić. Widoczność pozostaje bez zmian.
4. Jeśli masz już sprawdzony raport, w tym samym oknie użyj osobnego pola **Raport prób WonderLynx (.tsv)**. Program porówna numery WL i identyfikatory UUID. Uzupełni tylko puste klasy. Wiersze ze sprzecznymi statusami wymagają ręcznego zaznaczenia. Wybierz **Przenieś do tabeli**, sprawdź podgląd, a potem **Zatwierdź zmiany**.

Raport UTF-8 do 2 MiB zawiera maksymalnie 2000 wierszy danych. Nagłówki to `WonderLynx-Trials-v1`, `id`, `klasy`, `potwierdzenie`, oddzielone tabulatorami. Każdy wiersz zawiera numer WL, UUID karty, cyfry klas bez separatorów (np. `234`) i krótkie uzasadnienie bez danych osobowych. Uzasadnienie jest widoczne wyłącznie w podglądzie. Raport zachowaj poza repozytorium.

Panel sprawdza oznaczenia WL, tytuły i wybrane dawne nazwy. Nie rozpoznaje dowolnych parafraz ani tekstu na zdjęciach. Obsługuje dokumenty DOCX, ODT, tekstowe komórki XLSX, tekstowe PDF-y do 150 stron, TXT, CSV, TSV i Markdown. Limit to 250 plików, 8 MiB na plik i 64 MiB łącznie. Pominięte dokumenty są sygnalizowane. Przeglądarka przetwarza dane lokalnie, pliki i ich nazwy nie są zapisywane w Supabase. Ponowne sprawdzenie wymaga ponownego wyboru plików.

## Materiały z Drive · krok 04

Po otwarciu projektu prywatne załączniki widać bezpośrednio pod opisem. Przy więcej niż ośmiu plikach można przeszukać ich nazwy i opisy. Kliknięcie nazwy otwiera oryginał na Dysku Google z dotychczasowymi uprawnieniami.

Strzałka w nagłówku wraca do katalogu w tej samej karcie. Administrator z aktywną sesją widzi załączniki także pod opisem opublikowanej aktywności. Publikacja nie udostępnia prywatnych plików odwiedzającym. Na wspólnym komputerze wybierz **Wyloguj** przed odejściem.

W edytorze **…** obok pliku pozwala przenieść go do innego projektu. **Przenieś** zapisuje przypisanie od razu. Przy konflikcie zamknij kartę projektu i otwórz ją ponownie. Aplikacja pobiera tylko materiały bieżącej karty. Nie synchronizuje nowych plików automatycznie.

Do pierwszego uruchomienia służy kompletny prywatny plik SQL 04 z indeksami i szkicami. Uruchom go w SQL Editor projektu WonderLynx2. Plik w repozytorium `supabase/04-resources.sql` zawiera sam schemat i politykę dostępu. Nie umieszczaj prywatnego importu w Git ani w katalogu strony. Panel wymaga roli administratora z tabeli wl_admins. Materiały nie są dowodem przeprowadzenia zajęć i nie zmieniają statusu prób.

## Krok 05 · ochrona równoczesnych zmian

Skrypt `supabase/05-activity-version.sql` dodaje do kart numer wersji zwiększany w bazie przy każdej aktualizacji. Panel sprawdza wersję w chwili zapisu. Gdy wykryje równoczesny zapis, ponownie porównuje pola przed drugą próbą. Treści opisów nie trafiają do adresu zapytania. W instalacjach sprzed kroku 05 poprzednie zabezpieczenia statusów, aplikacji i tagów nadal działają.
