# ALPINOSS — Cinematic Visual System

## Decyzja właściciela
Zatwierdzony kierunek: zachować istniejące logo ALPINOSS i przenieść zatwierdzoną koncepcję makiety do całej platformy. Styl kosmiczny, futurystyczny, premium: głęboka czerń i granat, elektryczny błękit, złote akcenty, szkło/holograficzne panele, przestrzenne karty i płynne przejścia.

## Zasady interfejsu
- Minimalna ilość tekstu; krótkie etykiety i jednoznaczne działania.
- Użytkownik jest prowadzony krok po kroku (rejestracja, profil, następne zadanie).
- Jedna spójna biblioteka wizualna dla strony i Androida.
- Zachować istniejące funkcje, API, logowanie i bezpieczeństwo.
- Animacje mają wspierać orientację, nie blokować działania; respektować `prefers-reduced-motion` i ograniczenia urządzeń.
- Materiały graficzne mogą być przygotowane w 4K, ale interfejs ma renderować się responsywnie w natywnej rozdzielczości urządzenia.

## Elementy stylu
- Tła: kosmiczne, ciemne, z subtelną głębią i światłem.
- Panele: półprzezroczyste, warstwowe, z delikatną krawędzią i cieniem.
- Akcenty: złoto dla działań i wyróżnień; błękit dla technologii i AI.
- Karty modułów: AI, Marketplace, Community, Rewards, Business.
- Przejścia: krótkie, płynne wejścia/wyjścia i reakcje na dotyk.
- Logo pozostaje bez zmian.

## Zakres wdrożenia
1. Wspólny system kolorów, paneli, kart, przycisków i animacji.
2. Strona internetowa / PWA.
3. Aplikacja Android (React Native / Expo).
4. Ekrany rejestracji, główne menu, AI, Marketplace, Community, Rewards, Business i ustawienia.
5. Zestaw grafik do Google Play po zatwierdzeniu interfejsu.

## Granice tej pierwszej zmiany
Ta gałąź wprowadza pierwszą warstwę stylistyczną strony i aktualizuje bazową paletę aplikacji mobilnej. Nie zmienia backendu, płatności, bazy Render, DNS, sekretów ani istniejących przepływów kont. Nie jest to jeszcze kompletne wdrożenie wszystkich animacji ani publikacja produkcyjna.

## Postęp integracji — 7 grudnia 2026
- Strona główna i workspace: kosmiczne tło, warstwowe panele, akcenty złoto/błękit, reakcje dotykowe i przejścia sekcji.
- Android: ujednolicona paleta i karty modułów; dodane krótkie przejście ekranów z poszanowaniem ustawienia ograniczenia ruchu.
- AI: dodana wyłącznie dekoracyjna animowana reprezentacja trybu standby. Funkcja AI pozostaje wyłączona do czasu konfiguracji providera, budżetu i testów.
- Konto: spójny motyw zastosowany na ekranach rejestracji/logowania, odzyskiwania hasła i usuwania konta.
- Aktualny podgląd Netlify dla PR #62 jest gotowy. Typecheck i kontrola strony głównej dla ostatniego commita zakończone sukcesem; budowanie APK i walidacja Androida pozostają w toku.
- Nadal wymagane: fizyczny test APK na urządzeniu, pełny przegląd wszystkich ścieżek i ekranów, kontrola kontrastu/dostępności oraz akceptacja właściciela przed scaleniem i wdrożeniem produkcyjnym.
