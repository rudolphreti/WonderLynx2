# WonderLynx2 — do zrobienia

Kolejne decyzje dotyczą dostępu do Drive i sprawdzenia kart z pedagogami. Widoczność w katalogu nadal ustala administrator.

## P0 — kategorie i zrozumiałe opisy

- [x] [Porównać kategorie z materiałami BiM](docs/taksonomia.md). Uprościć katalog do siedmiu kategorii i połączyć tematy tagami. W podręczniku nr 4890 na s. 4 PDF kolory dotyczą cyklu planowania zajęć.
- [x] Przejrzeć 203 karty. Uprościć 105 krótkich opisów. W **Gemeinsamkeiten** pokazać, jak przez chmurę zainteresowań znaleźć osoby ze wspólnym hobby.

## P0 — integracja z Google Drive

- [ ] Połączyć edytor z wybranym folderem Drive przez OAuth z minimalnym zakresem dostępu do odczytu. Identyfikatory folderów i tokeny przechowywać poza publiczną aplikacją.
- [ ] Po autoryzacji sprawdzić dostęp do właściwego folderu, porównać dokumentację przeprowadzonych zajęć i potwierdzić kandydatów do publikacji.
- [ ] Pobierać wersje katalogu do prywatnego importu. Zachować UUID, powiązania ilustracji i dawne adresy. Pokazać różnice i konflikty przed akceptacją. Brak wiersza wymaga sprawdzenia.
- [ ] Oddzielić szkice od publikacji. Eksportować wyłącznie zatwierdzone pola, bez notatek szkolnych. Zachować lokalny import na wypadek braku sieci.
- [ ] Sprawdzić ponowną synchronizację bez zmian, zmianę tytułu, cofnięcie dostępu i awarię połączenia.

## P1 — wyszukiwanie i filtrowanie

- [x] Rozdzielić zakładki **Schule** i **Ausflüge**. Pozostawić sortowanie wycieczek według odległości, czasu i liczby przesiadek.
- [x] Rozciągnąć okno filtrów na cały ekran i przenieść klasy do osobnego pola w bazie oraz osobnej sekcji filtrów.
- [x] Dodać motyw systemowy, jasny i ciemny. Zapamiętać ręczny wybór w przeglądarce.

- [x] Ujednolicić nazwy **IT/Technologie** i **Gesellschaft** w katalogu i w panelu. Usunąć klasy z kafelków, zachowując filtry i szczegóły.
- [x] Wydzielić **Jahreszeiten** i **Schulfächer** z tagów w Supabase, filtrach, szczegółach i panelu. Zachować cztery pory roku i powiązać zadania z przedmiotami austriackiej Volksschule.
- [x] **Rozbudować filtrowanie według tagów.**
  - [x] Dopasowywać liczbę kolumn do szerokości okna. Każda litera pozostaje ze swoimi tagami w jednej kolumnie. Tagi zawijają się w obrębie grupy.
  - [x] Posortować tagi alfabetycznie zgodnie z językiem interfejsu (`de-AT`). Każdą grupę poprzedzić nagłówkiem z odpowiednią literą alfabetu.
  - [x] Przy każdym tagu wyświetlać w nawiasie liczbę pasujących aktywności, np. **Musik (12)**.
  - [x] Po każdym wyborze zawężać wyniki do aktywności, które mają wszystkie zaznaczone tagi. Spośród pozostałych tagów pokazywać tylko te, które występują w aktualnych wynikach. Aktualizować liczniki i ukrywać puste grupy literowe.
  - [x] Pozostawić zaznaczone tagi widoczne i umożliwić ich odznaczanie. Po odznaczeniu ponownie przeliczyć wyniki i przywrócić pasujące tagi.

## P1 — przygotowanie kart do publikacji

- [x] Rozszerzyć [materiały Ankeruhr](ankeruhr/index.html) na podstawie udostępnionej dokumentacji. Dodać znaczenia słowa „Anker”, quiz z własnymi motywami, zadanie do obserwacji i szablon klasowego zegara. Zachować cztery osobne karty.
- [x] Sprawdzić stan [Komponisten](https://github.com/rudolphreti/Komponisten). W repozytorium jest edytor kart „Klangspuren”. [Wdrożenie edytora](https://github.com/rudolphreti/Komponisten/actions/runs/42403727126) zakończyło się powodzeniem. W WonderLynx pozostawić status **Idee**.
- [ ] Potwierdzić właściwy adres **Timagio** na Azure dla WL-012, WL-037 i WL-075, przetestować działanie i dopiero wtedy włączyć odnośnik. W udostępnionych plikach i przeszukanych repozytoriach brakuje potwierdzonego adresu.
- [x] Przygotować prywatny arkusz do prób z pedagogami. Zawiera 12 propozycji, założenia czasowe, materiały, warunki kosztowe, 15 prób wyszukiwania i przegląd opisów oraz miniatur. Zamiast wycofanego WL-079 zaproponowano WL-110.
- [ ] Zweryfikować scenariusze z pedagogami. Zmierzyć rzeczywisty czas przygotowania i trwania, sprawdzić ilości materiałów i koszt na dziecko. Dopiero po weryfikacji udostępnić filtry czasu całych zajęć i budżetu.
- [x] Sprawdzić przypisanie ilustracji. Każda z 203 kart ma własną miniaturę. Poprawić WL-109 i uzupełnić WL-131–137.
- [ ] Zatwierdzić opis, ilustrację i prawa do materiałów na każdej nowej karcie przed oznaczeniem jej jako **Öffentlich**. Przy wycieczkach zweryfikować także trasę i aktualne warunki.

## P2 — konta użytkowników

- [ ] Przywrócić **Merkliste** po wprowadzeniu logowania użytkowników. Powiązać zapisane pomysły z kontem.

## P2 — instrukcje dla agentów AI

- [ ] Rozstrzygnąć, czy główną wersję instrukcji dla agentów AI przechowywać w repozytorium (np. w pliku `AGENTS.md`) zamiast na Dysku Google. W obecnej konfiguracji Codex nie ma dostępu do Dysku Google.

## Zrobione — Google Drive

- [x] Odczytywać pliki z lokalnego folderu synchronizowanego z Drive i proponować potwierdzone przez pedagoga próby do zatwierdzenia w tabeli.
- [x] Przygotować odczyt wybranego folderu przez Drive API dla środowiska Cloud, z testem na danych przykładowych.
