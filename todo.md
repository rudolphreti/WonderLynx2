# WonderLynx2 — do zrobienia

- [ ] Ponownie przeanalizować wszystkie opisy aktywności. Każdy opis powinien jasno wyjaśniać, co robią uczestnicy i jaki jest cel aktywności. W przypadku **Gemeinsamkeiten** sformułowanie „Eine Wolke aus Traumwörtern” jest niezrozumiałe i pomija główny cel aplikacji. Uczestnicy tworzą w niej **chmurę zainteresowań**, dzięki której mogą odkryć, co ich łączy.
- [ ] Zmienić nazwę kategorii **Technik** na **IT**.
- [ ] Rozstrzygnąć, czy główną wersję instrukcji dla agentów AI przechowywać w repozytorium (np. w pliku `AGENTS.md`) zamiast na Dysku Google. W obecnej konfiguracji Codex nie ma dostępu do Dysku Google.

## Taksonomia i filtrowanie

- [ ] **Ocenić obecną taksonomię.** Porównać kategorie z wytycznymi BiM i ustalić, w jakim zakresie warto do nich nawiązać. Sprawdzić, czy obecne kategorie pasują do aktywności i ułatwiają ich wyszukiwanie. Rozważyć pozostawienie kategorii, uproszczenie podziału lub całkowitą rezygnację z kategorii.
- [ ] **Dodać pory roku do taksonomii** niezależnie od decyzji o kategoriach. Uwzględnić wszystkie cztery pory roku (Frühling, Sommer, Herbst, Winter).
- [ ] **Rozbudować filtrowanie według tagów.**
  - [ ] Wyświetlać tagi w kontenerze (`div`), który dopasowuje się do szerokości ekranu. Tagi powinny zawijać się do kolejnych wierszy.
  - [ ] Posortować tagi alfabetycznie zgodnie z językiem interfejsu (`de-AT`). Każdą grupę poprzedzić nagłówkiem z odpowiednią literą alfabetu.
  - [ ] Przy każdym tagu wyświetlać w nawiasie liczbę pasujących aktywności, np. **Musik (12)**.
  - [ ] Po każdym wyborze zawężać wyniki do aktywności, które mają wszystkie zaznaczone tagi. Spośród pozostałych tagów pokazywać tylko te, które występują w aktualnych wynikach. Aktualizować liczniki i ukrywać puste grupy literowe.
  - [ ] Pozostawić zaznaczone tagi widoczne i umożliwić ich odznaczanie. Po odznaczeniu ponownie przeliczyć wyniki i przywrócić pasujące tagi.
