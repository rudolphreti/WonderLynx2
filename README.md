# WonderLynx2

Mobilny katalog aktywności dla pedagogów. Interfejs jest w języku niemieckim (de-AT). Katalog publiczny pokazuje wyłącznie opublikowane aktywności z Supabase. Identyfikatory i aliasy umożliwiają otwieranie kart przez `?id=`. Ulubione są zapisywane lokalnie w przeglądarce.

## GitHub Pages

Po każdej zmianie na `main` workflow `.github/workflows/pages.yml` buduje i publikuje [katalog](https://rudolphreti.github.io/WonderLynx2/) oraz [logowanie administratora](https://rudolphreti.github.io/WonderLynx2/admin/). Po wdrożeniu sprawdza oba adresy. Panel otwiera się też po kliknięciu **Admin** w górnym menu.

Katalog i [panel administratora](admin/README.md) korzystają z tej samej tabeli `wl_activities`. Odczyt publiczny wymaga polityki RLS zezwalającej anonimowym użytkownikom wyłącznie na wiersze z `visibility = 'published'`. Katalog dodatkowo filtruje widoczność i pobiera tylko pola potrzebne do wyświetlenia kart. Notatki pozostają w oddzielnej tabeli. Stan **Publiczny** udostępnia projekt bez ponownego wdrażania kodu. Szkic i archiwum ukrywają go.

Katalog odświeża się po wejściu na stronę, po powrocie do karty i po informacji o zmianie z panelu otwartego w tej samej przeglądarce. Plik `data.json` zawiera starsze 124 rekordy do testów i demonstracji. Workflow wyklucza go z publikacji. Strona rozróżnia brak opublikowanych projektów i błąd pobierania danych. W obu przypadkach pozostaje dostępny przycisk **Admin**.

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

- W `images/` są 124 osobne ilustracje WebP wygenerowane dla katalogu. Nazwa pliku odpowiada trwałej referencji, np. `WL-077.webp`. Przy zmianie nazwy aktywności zachowaj jej referencję, UUID i aliasy.
- W `catalog.js` znajdują się przypisania kategorii, wyszukiwanie i rozpoznawanie dawnych adresów. Kategorie są propozycją redakcyjną. Tag `Experiment` obejmuje też karty oznaczone wcześniej jako `Experimente`. Wyszukiwarka przyjmuje obie formy.
- Czcionka Nunito pochodzi z pakietu `@fontsource-variable/nunito` 5.3.1. Licencję SIL OFL dołączono w `fonts/OFL.txt`.
- Priorytety integracji z Google Drive są opisane w [TODO.md](TODO.md).
