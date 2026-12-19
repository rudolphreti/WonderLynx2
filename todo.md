# WonderLynx2 — do zrobienia

Proponowana kolejność prac. Zacząć od oceny kategorii i poprawy opisów. Równolegle sprawdzić dostęp do Drive. Prace nad katalogiem mogą trwać także podczas oczekiwania na autoryzację.

## P0 — kategorie i zrozumiałe opisy

- [ ] **Ocenić obecną taksonomię.** Porównać kategorie z wytycznymi BiM i ustalić, w jakim zakresie warto do nich nawiązać. Sprawdzić, czy obecne kategorie pasują do aktywności i ułatwiają ich wyszukiwanie. Rozważyć pozostawienie kategorii, uproszczenie podziału lub całkowitą rezygnację z kategorii.
- [ ] Ponownie przeanalizować wszystkie opisy aktywności. Każdy opis powinien jasno wyjaśniać, co robią uczestnicy i jaki jest cel aktywności. W przypadku **Gemeinsamkeiten** sformułowanie „Eine Wolke aus Traumwörtern” jest niezrozumiałe i pomija główny cel aplikacji. Uczestnicy tworzą w niej **chmurę zainteresowań**, dzięki której mogą odkryć, co ich łączy.

## P0 — integracja z Google Drive

- [ ] Połączyć edytor z wybranym folderem Drive przez OAuth z minimalnym zakresem dostępu do odczytu. Identyfikatory folderów i tokeny przechowywać poza publiczną aplikacją.
- [ ] Po autoryzacji sprawdzić dostęp do właściwego folderu, porównać dokumentację przeprowadzonych zajęć i potwierdzić kandydatów do publikacji.
- [ ] Pobierać wersje katalogu do prywatnego importu. Zachować UUID, powiązania ilustracji i dawne adresy. Pokazać różnice i konflikty przed akceptacją. Brak wiersza wymaga sprawdzenia.
- [ ] Oddzielić szkice od publikacji. Eksportować wyłącznie zatwierdzone pola, bez notatek szkolnych. Zachować lokalny import na wypadek braku sieci.
- [ ] Sprawdzić ponowną synchronizację bez zmian, zmianę tytułu, cofnięcie dostępu i awarię połączenia.

## P1 — wyszukiwanie i filtrowanie

- [ ] Zmienić nazwę kategorii **Technik** na **IT**.
- [ ] **Dodać pory roku do taksonomii** niezależnie od decyzji o kategoriach. Uwzględnić wszystkie cztery pory roku (Frühling, Sommer, Herbst, Winter).
- [ ] **Rozbudować filtrowanie według tagów.**
  - [ ] Wyświetlać tagi w kontenerze (`div`), który dopasowuje się do szerokości ekranu. Tagi powinny zawijać się do kolejnych wierszy.
  - [ ] Posortować tagi alfabetycznie zgodnie z językiem interfejsu (`de-AT`). Każdą grupę poprzedzić nagłówkiem z odpowiednią literą alfabetu.
  - [ ] Przy każdym tagu wyświetlać w nawiasie liczbę pasujących aktywności, np. **Musik (12)**.
  - [ ] Po każdym wyborze zawężać wyniki do aktywności, które mają wszystkie zaznaczone tagi. Spośród pozostałych tagów pokazywać tylko te, które występują w aktualnych wynikach. Aktualizować liczniki i ukrywać puste grupy literowe.
  - [ ] Pozostawić zaznaczone tagi widoczne i umożliwić ich odznaczanie. Po odznaczeniu ponownie przeliczyć wyniki i przywrócić pasujące tagi.

## P1 — przygotowanie kart do publikacji

- [ ] Uzupełnić materiały Ankeruhr o udostępnione materiały źródłowe. Zweryfikować adres Timagio na Azure i stan aplikacji Komponisten.
- [ ] Zweryfikować scenariusze pilotażowe z pedagogami. Uzupełnić czasy, materiały i koszty przed udostępnieniem filtrów opartych na tych danych.
- [ ] Przed publikacją zatwierdzić treść i ilustracje nowych kart.

## P2 — instrukcje dla agentów AI

- [ ] Rozstrzygnąć, czy główną wersję instrukcji dla agentów AI przechowywać w repozytorium (np. w pliku `AGENTS.md`) zamiast na Dysku Google. W obecnej konfiguracji Codex nie ma dostępu do Dysku Google.

## Zrobione — Google Drive

- [x] Odczytywać pliki z lokalnego folderu synchronizowanego z Drive i proponować potwierdzone przez pedagoga próby do zatwierdzenia w tabeli.
- [x] Przygotować odczyt wybranego folderu przez Drive API dla środowiska Cloud, z testem na danych przykładowych.
