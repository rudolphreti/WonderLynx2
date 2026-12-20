# WonderLynx2

Mobilny katalog aktywności dla dzieci i pedagogów. Interfejs jest w języku niemieckim (de-AT). Katalog publiczny pokazuje wyłącznie opublikowane aktywności z Supabase. Identyfikatory i aliasy umożliwiają otwieranie kart przez `?id=`. Katalog, panel i materiały Ankeruhr domyślnie korzystają z motywu systemowego (**System**). Po wybraniu **Hell** lub **Dunkel** przeglądarka zapamiętuje ustawienie dla całej aplikacji.

## GitHub Pages

Po każdej zmianie na `main` workflow `.github/workflows/pages.yml` buduje i publikuje [katalog](https://rudolphreti.github.io/WonderLynx2/) oraz [logowanie administratora](https://rudolphreti.github.io/WonderLynx2/admin/). Po wdrożeniu sprawdza oba adresy. Panel otwiera się też po kliknięciu **Admin** w górnym menu.

Katalog i [panel administratora](admin/README.md) korzystają z tej samej tabeli `wl_activities`. Odczyt publiczny wymaga polityki RLS zezwalającej anonimowym użytkownikom wyłącznie na wiersze z `visibility = 'published'`. Katalog dodatkowo filtruje widoczność i pobiera tylko pola potrzebne do wyświetlenia kart. Notatki pozostają w oddzielnej tabeli. Stan **Öffentlich** udostępnia projekt bez ponownego wdrażania kodu. Szkic i archiwum ukrywają go.

Katalog odświeża się po wejściu na stronę, po powrocie do karty i po informacji o zmianie z panelu otwartego w tej samej przeglądarce. Plik `data.json` zawiera starsze 124 rekordy do testów i demonstracji. Workflow wyklucza go z publikacji. Strona rozróżnia brak opublikowanych projektów i błąd pobierania danych. W obu przypadkach pozostaje dostępny przycisk **Admin**.

## Jak szukać

Zakładka **Schule** zawiera sześć kategorii zajęć szkolnych. **Alle** pokazuje wszystkie kategorie tej zakładki. [**Ausflüge**](https://rudolphreti.github.io/WonderLynx2/?topic=trips) zawiera wycieczki, domyślnie od miejsca położonego najbliżej szkoły. Można je też ułożyć według czasu dojazdu lub liczby przesiadek. Wyszukiwanie i losowanie działają w obrębie wybranej zakładki. [Opis kategorii i materiały BiM](docs/taksonomia.md).

Okno **Filter** zajmuje cały ekran. Na małym ekranie stuknij nazwę grupy, aby ją rozwinąć. W każdej z grup **Klassen**, **Jahreszeiten** i **Schulfächer** można wybrać kilka wartości. W obrębie grupy wystarczy jedna z nich. Karta musi spełniać warunki wszystkich użytych grup i zawierać wszystkie wybrane **Schlagwörter**. Na przykład zaznaczenie **Sommer** i **Winter** wraz z **Sachunterricht** wyszuka zajęcia z tego przedmiotu na lato lub zimę.

Każdy licznik przy klasie, porze roku lub przedmiocie uwzględnia pozostałe grupy i wybrane tagi. Zakładki **Schule** i **Ausflüge** pokazują przedmioty przypisane do opublikowanych kart w danej zakładce. Wyszukiwarka katalogu uwzględnia wszystkie grupy, a pole **Schlagwort suchen** przeszukuje tylko tagi. Zamknięcie okna bez zatwierdzenia zachowuje poprzednie filtry.

Klasy, pory roku i przedmioty widać w szczegółach pomysłu, filtrach i panelu administratora. W starszej instalacji przed aktualizacją panelu uruchom kolejno [08-grades.sql](supabase/08-grades.sql) i [09-seasons-subjects.sql](supabase/09-seasons-subjects.sql). Migracje przenoszą przypisania do osobnych pól `grades`, `seasons` i `subjects`. Druga migracja dodaje także [powiązania z przedmiotami Volksschule](docs/taksonomia.md) na podstawie opisów istniejących kart. Ponowne uruchomienie zachowuje zmiany administratora, w tym ręcznie wyczyszczone pola.

W starszych bazach [migracja 07-topics.sql](supabase/07-topics.sql) przypisuje 30 kart z dawnej kategorii **Wissen** do nowych kategorii. Pomija karty z kategorią zmienioną już przez redaktora.

## Ausflüge

[Lista wycieczek w panelu](https://rudolphreti.github.io/WonderLynx2/admin/?topic=trips) obejmuje również szkice. W [katalogu](https://rudolphreti.github.io/WonderLynx2/?topic=trips) widać tylko opublikowane karty. Migracja [06-trips.sql](supabase/06-trips.sql) dodaje opcjonalne pole `trip`. Dane wycieczek pozostają w Supabase. Ilustracje WebP w folderze `images` są publiczne, również dla szkiców.

Wybierz **Kategorie → Ausflüge**, aby edytować odległość od szkoły w linii prostej, przedział czasu dojazdu z dojściem pieszym, liczbę przesiadek, trasę, koszt programu, datę i uwagi. Przy jednej znanej wartości czasu wystarczy **Anfahrt bis**. Filtr czasu wykorzystuje górną granicę. Pozostaw puste pola przy braku danych. Wartość zero oznacza bezpośredni dojazd w polu przesiadek.

Trasy i czasy pochodzą z przekazanego katalogu z 26.09.2026. Przybliżone odległości obliczono poza aplikacją do punktów orientacyjnych przy celach lub w pobliżu przystanków. Wykorzystano m.in. dane szkół, muzeów i parków [Stadt Wien – data.wien.gv.at](https://data.wien.gv.at/) na licencji [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Zmiana szkoły wymaga ponownego obliczenia odległości.

## Uruchomienie

Z katalogu projektu uruchom `python3 -m http.server 3000 --bind 127.0.0.1` i otwórz port 3000 na tym samym komputerze. Odczyt katalogu wymaga połączenia z Supabase. Wspólny adres i klucz publiczny znajdują się w `supabase.js`. Nie umieszczaj w nim kluczy administracyjnych. Panel wymaga osobnego zbudowania zgodnie z instrukcją w folderze `admin`.

## Prywatny podgląd pełnego katalogu

Użyj Node.js 22.18+ lub 24. Uruchom polecenia w katalogu projektu. W przykładzie plik CSV i rejestr z pakietu znajdują się w katalogu nadrzędnym, poza serwerem i repozytorium.

```sh
npm ci
npm run check
npm test
npm run catalog -- ../activities.de-AT.csv ../catalog.staging.json
```

Ostatnie polecenie porównuje źródła w pamięci. Raport pokazuje liczbę dopasowań, szkiców, aliasów i rozbieżności. Zmiana tytułu, usunięcie wiersza lub nieznana referencja wymaga sprawdzenia. Porównanie nie nadaje nowych UUID i nie aktualizuje plików wejściowych.

Po sprawdzeniu raportu można podać ostatni argument, aby utworzyć prywatny plik HTML z osadzonymi ilustracjami, czcionką i treścią. Plik docelowy musi być nowy i znajdować się poza repozytorium.

```sh
npm run catalog -- ../activities.de-AT.csv ../catalog.staging.json ../WonderLynx2.html
```

Otwórz pobrany HTML w przeglądarce z włączonym JavaScriptem. **Plik zawiera wszystkie szkice w postaci jawnej.** Zachowaj go lokalnie. Podgląd nie korzysta z kont ani z synchronizacji. Prywatne dane wejściowe i wygenerowany HTML należy trzymać poza katalogiem udostępnianym przez serwer.

## Ilustracje i rozwój

- W `images/` znajdują się ilustracje WebP do kart. Nazwa pliku odpowiada trwałej referencji, np. `WL-077.webp`. Przy zmianie nazwy aktywności zachowaj jej referencję, UUID i aliasy.
- W `catalog.js` znajdują się przypisania kategorii, wyszukiwanie i rozpoznawanie dawnych adresów. Kategorie są propozycją redakcyjną. Tag `Experiment` obejmuje też karty oznaczone wcześniej jako `Experimente`. Wyszukiwarka przyjmuje obie formy.
- Czcionka Nunito pochodzi z pakietu `@fontsource-variable/nunito` 5.3.1. Licencję SIL OFL dołączono w `fonts/OFL.txt`.
- Wspólna [lista zadań projektu](todo.md) obejmuje także integrację z Google Drive.

## Wydanie 03

Wersja demonstracyjna i aktualizacja SQL korzystają z tych samych poprawek w `admin/edition.json`. Bazowy zestaw `data.json` pozostaje punktem odniesienia do wykrywania wcześniejszych zmian. Stare UUID i aliasy nadal działają. Nowe karty WL-125–130 są szkicami. Otwieranie karty działa także przez `?id=WL-004`. Karty z tagiem Ankeruhr lub Astronomie wskazują inne opublikowane karty tego samego tematu. [Karta pracy do druku](ankeruhr/index.html) jest samodzielna.

Polecenie `node tools/edition.mjs ../WonderLynx2-03.sql` tworzy nowy plik poza repozytorium. Opcjonalny drugi argument to prywatny plik JSON mapujący numery WL na notatki do dopisania. Wariant z notatkami należy przygotować przed pierwszym wykonaniem. Po 01 i 02 uruchom kompletny plik 03 w SQL Editor. Wersja jest rejestrowana w `wl_migrations`, ponowne wykonanie nie importuje danych drugi raz. Zmiany w już opublikowanych kartach wchodzą w życie od razu. Sprawdź `skipped_fields` w wyniku. Nie umieszczaj wygenerowanego SQL, dokumentacji ani notatek w repozytorium lub na serwerze WWW.

Aplikacje mają wspólne adresy w `wl_apps`. Pole `wl_activities.app_ids` określa kolejność przycisków. RLS udostępnia tylko aktywne adresy wykorzystane w publicznych kartach. [Instrukcja administratora](admin/README.md) opisuje obsługę aplikacji i prywatnych załączników.

### Prywatny odczyt przez Google Drive API

Opcjonalne narzędzie do pracy agenta z wybranym folderem działa poza GitHub Pages. Wymaga dostępu do www.googleapis.com i aktualnego tokenu OAuth z prawem odczytu dokumentów, najlepiej konta mającego dostęp wyłącznie do wskazanego folderu. Zakres Drive `drive.readonly` obejmuje wszystkie pliki dostępne dla konta. Użyj dedykowanego konta z uprawnieniami czytelnika. Sam identyfikator folderu nie przyznaje dostępu. W środowisku Cloud podaj token wyłącznie w osobistym sekrecie `WL_DRIVE_READ_TOKEN` ograniczonym do www.googleapis.com. Token wygasa. Nie wstawiaj go do pliku, repozytorium, parametrów polecenia ani rozmowy.

Polecenie `python3 tools/drive.py ID_FOLDERU ../prywatny-import` pobiera obsługiwane dokumenty i podfoldery do nowego prywatnego katalogu poza repozytorium. Pliki są nazwane identyfikatorami, aby nie przenosić prywatnych nazw. Google Docs są eksportowane do TXT, w przypadku arkuszy Google CSV zawiera tylko pierwszy arkusz. Skróty nie są śledzone. Narzędzie nie zapisuje danych na Dysku ani w Supabase. Użyj osobnego folderu roboczego poza ścieżkami serwowanymi lub publikowanymi. Nie umieszczaj dokumentów w obrazie środowiska udostępnianym innym osobom. Test bez połączenia z kontem uruchom przez `python3 -B -m unittest discover -s tests -p '*_test.py'`.

## Materiały do zajęć

[Ankeruhr](https://rudolphreti.github.io/WonderLynx2/ankeruhr/) zawiera tekst z grą w pary, kartę obserwacji, quiz dźwiękowy i szablon klasowego zegara. Trzy krótkie melodie przygotowano do ćwiczenia. Przycisk **Drucken / PDF** pozwala wydrukować komplet lub wybrane strony. Materiały są dostępne pod własnym adresem niezależnie od widoczności czterech powiązanych kart.

W katalogu wpisz „Arbeitsblatt”, aby znaleźć karty z ćwiczeniami do druku. Ćwiczenie jest przypisane do pary WL i UUID. Przycisk **Arbeitsblatt drucken** drukuje samą kartę pracy. Prywatne załączniki i ich powiązania są dostępne oddzielnie w [panelu administratora](admin/README.md). Testy modułu uruchom poleceniem `node --test tests/resources.test.js`.
