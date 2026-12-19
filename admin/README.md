# Panel WonderLynx2

Na [GitHub Pages](https://rudolphreti.github.io/WonderLynx2/admin/) panel wymaga zalogowania. Wersja internetowa nie zawiera danych demonstracyjnych. Pobiera listę projektów po sprawdzeniu roli administratora. Ilustracje ładuje z katalogu `../images/`.

## Zarządzanie projektami

W kolumnach **Gotowość**, **Próba z grupą**, **Widoczność** i **Klasy** możesz poprawić wiele projektów przed zapisem. Zmiany pozostają w pamięci bieżącej karty. Filtry i liczniki na górze dotyczą zapisanych danych. Zmiana filtra zachowuje wszystkie poprawki.

Dolny pasek pokazuje liczbę zmienionych projektów oraz planowane publikacje i wycofania. **Pokaż zmiany** wyświetla wszystkie poprawione wiersze, także ukryte przez filtry. Możesz cofnąć zmiany w pojedynczym wierszu lub we wszystkich naraz.

**Zatwierdź zmiany** zapisuje wszystkie poprawione projekty, również te poza bieżącym widokiem. Każdy projekt jest zapisywany oddzielnie. W razie częściowego niepowodzenia poprawnie zapisane zmiany zostają w bazie, a **Ponów zapis** dotyczy tylko pozostałych wierszy.

Tytuł i miniatura otwierają formularz. Jeśli zmienisz status lub klasy istniejącego projektu albo otworzysz projekt z oczekującymi poprawkami, wybierz **Zastosuj w tabeli**, a następnie zatwierdź zmiany na pasku. Sam opis bez zmian w tabeli, nowe projekty i prywatne notatki mają osobne przyciski zapisu.

Klasy można łączyć dowolnie. Brak zaznaczeń oznacza, że klas jeszcze nie ustalono. Panel przechowuje wybór jako zarezerwowane tagi od `1. Klasse` do `4. Klasse` w kolumnie `tags`. Pozostałe tagi są edytowane osobno. Katalog pokazuje klasy na kartach i pozwala je filtrować. Zmiana klas lub tagów sprawdza poprzedni stan tablicy, aby nie nadpisać równoległej edycji. Po konflikcie cofnij poprawki w oznaczonym wierszu. Odśwież tabelę po zakończeniu pozostałych zmian.

## Wersja lokalna

Otwórz gotowy plik `WonderLynx2-Admin.html` w aktualnej przeglądarce. Demo korzysta z lokalnej kopii 122 projektów i ich ilustracji. Zmiany w demo znikają po wyjściu lub odświeżeniu. Nie umieszczaj prywatnych danych w pliku `data.json`, ponieważ jego zawartość trafia do wersji demonstracyjnej.

Logowanie korzysta z konta Supabase Auth projektu WonderLynx2. Po zalogowaniu panel odczytuje i zmienia dane bezpośrednio w Supabase. Sesja pozostaje w pamięci do odświeżenia lub zamknięcia strony. Przycisk **Wyloguj** kończy bieżącą sesję. Publiczny klucz aplikacji może być w pliku. Klucze tajne i hasła muszą pozostać poza kodem.

Uprawnienia wymuszają polityki RLS na tabelach `wl_admins`, `wl_activities` i `wl_notes` z kroku 01. Zapis ze statusem **Publiczny** udostępnia rekord w API bazy. Notatka pozostaje w osobnej tabeli dostępnej dla administratorów. Katalog na GitHub Pages korzysta bezpośrednio z opublikowanych rekordów.

## Budowanie

W folderze `admin` przy użyciu Node.js 22.18 lub nowszego uruchom

```sh
npm ci
npm run build
```

Wynikowy plik HTML zawiera skrypty, czcionkę i ilustracje. Zawsze buduj plik ponownie po zmianach w skryptach, aby zaktualizować skrót CSP.

Workflow używa `npm run build -- --pages ../_site/admin/index.html` po utworzeniu folderu docelowego. Do katalogu `_site/admin/` trafia wyłącznie wygenerowany formularz logowania z kodem panelu.

## Test przeglądarkowy

Po zbudowaniu uruchom `python3 smoke.py` w środowisku z biblioteką Playwright i Chromium. Możesz też podać ścieżkę do innego pliku wynikowego. Test przechwytuje ruch przeglądarki i symuluje odpowiedzi Supabase. Obejmuje demo, filtry, odmowę dostępu, odwołanie publikacji, edytowanie projektu, zapis notatek i konflikt edycji. Rzeczywiste logowanie wymaga osobnego sprawdzenia na koncie administratora.

Po przygotowaniu całego katalogu Pages uruchom `python3 smoke.py ../_site`, aby przetestować przejście z katalogu do logowania, powrót, brak trybu demonstracyjnego i wyświetlanie miniatur.
