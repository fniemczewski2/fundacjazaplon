/**
 * Treść stron prawnych. Teksty są projektem opartym na faktycznym działaniu serwisu i wymagają weryfikacji
 * przez prawnika Fundacji przed uznaniem ich za obowiązujące.
 */
export type LegalSection = { heading: string; paragraphs?: string[]; items?: string[] };

export const LEGAL_UPDATED = '29 listopada 2026 r.';

// DO WERYFIKACJI PRAWNIKA (teksty niżej opisują faktyczne działanie serwisu, ale nie są potwierdzone prawnie):
//  - art. 10 RODO: konkretny przepis (oraz podstawa 5-letniego przechowywania pliku KRK po zakończeniu umowy) upoważniający do przetwarzania zaświadczenia o niekaralności (sekcja 2),
//  - rola Stripe i Microsoftu: powierzenie czy odrębny administrator, umowy powierzenia (sekcja 3),
//  - okresy przechowywania umów i dowodów podpisu (sekcja 4),
//  - podstawa zgody na cookies: art. 399 Prawa komunikacji elektronicznej (sekcja 6).

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    heading: '1. Administrator danych',
    paragraphs: [
      'Administratorem danych osobowych jest Fundacja „Zapłon” z siedzibą w Baranówku 19B, 62-050 Mosina (KRS 0001178189, NIP 7773448597, REGON 541978238).',
      'Kontakt w sprawach danych osobowych: biuro@zaplon.org.pl.',
    ],
  },
  {
    heading: '2. Cele, podstawy prawne i zakres danych',
    items: [
      'Formularz kontaktowy (imię i nazwisko, e-mail, treść wiadomości): odpowiedź na wiadomość, art. 6 ust. 1 lit. f RODO (prawnie uzasadniony interes: obsługa korespondencji). Wiadomość trafia na skrzynkę e-mail Fundacji i nie jest zapisywana w bazie serwisu.',
      'Newsletter i pobieranie materiałów (imię, e-mail): wysyłka wybranych materiałów i informacji o działaniach Fundacji, art. 6 ust. 1 lit. a RODO (zgoda). Zapis wymaga potwierdzenia w wiadomości e-mail. Zgodę możesz wycofać w każdej chwili, w tym linkiem w stopce wiadomości.',
      'Darowizny online (imię, e-mail, kwota; przy wpłacie cyklicznej także identyfikator klienta w Stripe): obsługa darowizny i potwierdzenie wpłaty, art. 6 ust. 1 lit. b i c RODO. Dane płatnicze (w tym numer karty) wprowadzasz na stronie Stripe, Fundacja ich nie widzi. Wpłatą cykliczną zarządzasz (anulowanie, zmiana karty) przez panel Stripe, do którego prowadzi link z potwierdzenia lub strona /subskrypcja. Zgoda na informacje o działaniach Fundacji jest dobrowolna, niezależna od wpłaty (art. 6 ust. 1 lit. a RODO).',
      'Rozliczenia faktur (imię i nazwisko, e-mail, cel wydatku, kwota, numer rachunku, plik faktury lub numer KSeF): weryfikacja i zwrot wydatku, art. 6 ust. 1 lit. b i c RODO. Faktura może zawierać dane osobowe innych osób, np. kontrahenta.',
      'Umowy wolontariackie i zlecenia (imię i nazwisko, e-mail, telefon, adres zamieszkania, numer PESEL, data urodzenia, numer rachunku, zakres i warunki współpracy, zgody i oświadczenia): zawarcie i wykonanie umowy oraz obowiązki prawne (m.in. podatkowe i ubezpieczeniowe), art. 6 ust. 1 lit. b i c RODO. Numer PESEL jest przechowywany w postaci zaszyfrowanej. Zgody dodatkowe (np. wizerunek, informacje o działaniach Fundacji) są dobrowolne i oparte na art. 6 ust. 1 lit. a RODO.',
      'Wolontariat osób małoletnich: dane osoby małoletniej podaje jej rodzic lub opiekun prawny, który także składa zgody i podpisuje dokumenty. Przetwarzamy wtedy również jego imię i nazwisko, e-mail, telefon i stopień pokrewieństwa lub rodzaj opieki.',
      'Weryfikacja osób pracujących z małoletnimi (zaświadczenie o niekaralności i sprawdzenie w rejestrze, gdy przepisy tego wymagają): wykonanie obowiązku prawnego dotyczącego ochrony małoletnich, art. 6 ust. 1 lit. c oraz art. 10 RODO. Plik zaświadczenia przechowujemy przez 5 lat po zakończeniu umowy, a następnie usuwamy; po usunięciu w systemie zostaje tylko data wystawienia, data weryfikacji i data usunięcia pliku.',
      'Podpis elektroniczny dokumentów (kod jednorazowy wysyłany e-mailem): zapisujemy czas podpisu, adres IP i dane przeglądarki (user-agent) oraz skrót treści dokumentu, jako dowód złożenia podpisu i zachowania integralności dokumentu, art. 6 ust. 1 lit. f RODO (prawnie uzasadniony interes: dochodzenie lub obrona roszczeń). Adres IP jest umieszczany w dokumencie potwierdzającym podpis.',
      'Statystyki odwiedzin (Google Analytics): analiza korzystania z serwisu, art. 6 ust. 1 lit. a RODO (zgoda). Bez zgody skrypt Google nie jest ładowany.',
      'Bezpieczeństwo serwisu (skrót adresu IP, rodzaj zdarzenia, czas): limity żądań, ochrona przed nadużyciami i atakami oraz wykrywanie prób włamania, art. 6 ust. 1 lit. f RODO. Skrót jest tworzony kluczem znanym wyłącznie Fundacji, więc nadal stanowi dane osobowe, ale nie ujawnia adresu IP.',
    ],
  },
  {
    heading: '3. Odbiorcy danych',
    paragraphs: [
      'Dane mogą być powierzane podmiotom, które świadczą Fundacji usługi techniczne: Supabase (baza danych i pliki), Vercel (hosting i logi serwera), Upstash (liczniki limitów żądań, zawierają wyłącznie skrót adresu IP), Microsoft (poczta e-mail oraz logowanie osób z zespołu), MailerLite (newsletter), Cloudflare (ochrona formularzy Turnstile) oraz, po wyrażeniu zgody, Google (statystyki). Dane dotyczące rozliczeń mogą być udostępniane podmiotowi obsługującemu księgowość Fundacji.',
      'Stripe przetwarza dane płatnicze także we własnym imieniu, jako odrębny administrator, na zasadach opisanych w jego polityce prywatności.',
      'Zdjęcia z profilu Fundacji na Instagramie wyświetlane w serwisie są pobierane przez Twoją przeglądarkę bezpośrednio z serwerów Meta (domeny cdninstagram.com i fbcdn.net), więc Meta widzi Twój adres IP. Fundacja nie przekazuje Meta żadnych innych danych, a przeglądarka nie wysyła adresu strony (referrer).',
      'Część tych podmiotów może przetwarzać dane poza Europejskim Obszarem Gospodarczym. Wówczas przekazanie opiera się na decyzji Komisji Europejskiej o odpowiednim stopniu ochrony albo na standardowych klauzulach umownych.',
      'Dane nie są sprzedawane ani wykorzystywane do zautomatyzowanego podejmowania decyzji, w tym profilowania, wywołujących wobec Ciebie skutki prawne.',
    ],
  },
  {
    heading: '4. Okres przechowywania',
    items: [
      'Wiadomości z formularza kontaktowego: do czasu zakończenia sprawy, a następnie do przedawnienia ewentualnych roszczeń.',
      'Newsletter: do wycofania zgody.',
      'Darowizny, rozliczenia faktur i dokumenty księgowe: przez okres wymagany przepisami podatkowymi i o rachunkowości (co do zasady 5 lat od końca roku obrotowego, w którym operacja została ostatecznie rozliczona).',
      'Umowy wolontariackie i zlecenia wraz ze zgodami i dowodami podpisu: przez czas trwania współpracy, a następnie do przedawnienia roszczeń i upływu terminów wynikających z przepisów podatkowych i ubezpieczeniowych.',
      'Plik zaświadczenia o niekaralności: 5 lat po zakończeniu umowy, następnie jest usuwany.',
      'Zdarzenia bezpieczeństwa (skrót adresu IP, rodzaj zdarzenia): do 12 miesięcy, następnie są usuwane automatycznie. Liczniki limitów żądań: do jednej godziny od zapisu.',
      'Dane przetwarzane na podstawie zgody: do jej wycofania, a po wycofaniu tylko tak długo, jak jest to potrzebne do wykazania, że zgoda była udzielona.',
    ],
  },
  {
    heading: '5. Twoje prawa',
    paragraphs: [
      'Masz prawo dostępu do danych, ich sprostowania, usunięcia, ograniczenia przetwarzania, przenoszenia (gdy przetwarzamy je na podstawie zgody lub umowy) oraz sprzeciwu wobec przetwarzania opartego na prawnie uzasadnionym interesie. Zgodę możesz wycofać w dowolnym momencie, bez wpływu na zgodność z prawem przetwarzania sprzed jej wycofania.',
      'Żeby skorzystać z praw, napisz na biuro@zaplon.org.pl. Masz prawo wnieść skargę do Prezesa Urzędu Ochrony Danych Osobowych (ul. Stawki 2, 00-193 Warszawa).',
      'Podanie danych w formularzach jest dobrowolne, ale niezbędne do realizacji danej czynności. Dla umów wolontariackich i rozliczeń podanie danych jest warunkiem zawarcia umowy lub wypłaty.',
    ],
  },
  {
    heading: '6. Pliki cookie i pamięć przeglądarki',
    paragraphs: [
      'Zapis informacji na Twoim urządzeniu bez zgody dotyczy wyłącznie elementów niezbędnych do działania serwisu i jego zabezpieczenia. Pozostałe (statystyka) wymagają Twojej zgody.',
    ],
    items: [
      'Niezbędne: zapisanie wybranego motywu (jasny lub ciemny) oraz Twojego wyboru dotyczącego cookies, w pamięci lokalnej przeglądarki.',
      'Niezbędne (zabezpieczenie formularzy): Cloudflare Turnstile ładuje się dopiero przy formularzu i może zapisać własne pliki cookie (m.in. _cfuvid), aby odróżnić człowieka od programu. Cloudflare przetwarza te dane na zasadach opisanych w swojej polityce prywatności.',
      'Niezbędne (podpis dokumentów): na stronie podpisu token dostępu jest przechowywany w pamięci sesji karty (sessionStorage) do zamknięcia karty.',
      'Niezbędne (zespół): zalogowane osoby z zespołu mają zapisaną sesję logowania oraz ustawienia panelu (np. dane przedstawiciela Fundacji w formularzu umów) w pamięci lokalnej przeglądarki.',
      'Formularz rozliczeń może zapisać wypełniony wniosek w pamięci przeglądarki (IndexedDB), jeśli w chwili wysyłki nie ma połączenia z siecią. Dane są usuwane po udanej wysyłce.',
      'Niezbędne (narzędzia): treści wpisane w narzędziach (zakładka Narzędzia) są zapisywane wyłącznie w pamięci lokalnej Twojej przeglądarki, aby nie zginęły po odświeżeniu strony. Nie są wysyłane do Fundacji. Usuniesz je przyciskiem „Nowy pusty projekt” na stronie Narzędzia albo w ustawieniach przeglądarki.',
      'Statystyczne (Google Analytics): ustawiane wyłącznie po kliknięciu „Akceptuję” w banerze. Wybór możesz zmienić w dowolnym momencie przyciskiem „Ustawienia cookies” w stopce strony. Po wycofaniu zgody zbieranie danych jest wyłączane od razu, a już zapisane pliki cookie wygasają zgodnie z ich okresem ważności lub możesz je usunąć w ustawieniach przeglądarki.',
    ],
  },
  {
    heading: '7. Osoby z zespołu logujące się do panelu',
    paragraphs: [
      'Osoby z zespołu logują się kontem Microsoft w domenie zaplon.org.pl. Przetwarzamy ich adres e-mail, przypisaną rolę (redaktor, administrator), informację o tym, kto i kiedy ją nadał, oraz ślad działań w panelu (np. zatwierdzenie umowy lub rozliczenia: osoba i czas). Podstawą jest prawnie uzasadniony interes Fundacji: zarządzanie dostępem i rozliczalność działań, art. 6 ust. 1 lit. f RODO. Dane te przechowujemy przez czas posiadania dostępu, a ślad działań przez czas przechowywania dokumentu, którego dotyczy.',
    ],
  },
];

export const TERMS_SECTIONS: LegalSection[] = [
  {
    heading: '1. Postanowienia ogólne',
    paragraphs: [
      'Regulamin określa zasady korzystania z serwisu zaplon.org.pl prowadzonego przez Fundację „Zapłon” z siedzibą w Baranówku 19B, 62-050 Mosina (KRS 0001178189).',
      'Korzystanie z serwisu oznacza akceptację regulaminu. Dane osobowe przetwarzamy zgodnie z Polityką prywatności.',
    ],
  },
  {
    heading: '2. Zakres usług',
    items: [
      'Przeglądanie treści informacyjnych o działalności Fundacji, aktualności, dokumentów i materiałów do pobrania.',
      'Wysyłanie wiadomości przez formularz kontaktowy.',
      'Zapis na newsletter, który wymaga potwierdzenia adresu e-mail. Rezygnacja jest możliwa w każdej chwili przez link w stopce wiadomości.',
      'Darowizny online, obsługiwane przez operatora płatności Stripe. Darowizna jest dobrowolna i przeznaczona na cele statutowe Fundacji.',
      'Formularze dla osób współpracujących z Fundacją (rozliczenie faktury, zgłoszenie współpracy, podpis dokumentów). Są dostępne wyłącznie dla osób, które z Fundacją współpracują.',
    ],
  },
  {
    heading: '3. Zasady korzystania',
    items: [
      'Zabronione jest podawanie w formularzach danych innych osób bez ich zgody oraz danych nieprawdziwych.',
      'Zabronione jest działanie zakłócające pracę serwisu, w tym zautomatyzowane wysyłanie formularzy i próby obejścia zabezpieczeń.',
      'Fundacja może ograniczyć dostęp osobom naruszającym regulamin.',
    ],
  },
  {
    heading: '4. Prawa autorskie',
    paragraphs: [
      'Treści serwisu (teksty, grafiki, logotypy) są chronione prawem autorskim. Materiały do pobrania można wykorzystywać do własnych działań społecznych, o ile ich opis nie stanowi inaczej, z podaniem źródła.',
    ],
  },
  {
    heading: '5. Reklamacje i kontakt',
    paragraphs: [
      'Uwagi i reklamacje dotyczące działania serwisu można zgłaszać na adres biuro@zaplon.org.pl. Odpowiadamy w terminie 14 dni.',
    ],
  },
  {
    heading: '6. Zmiany regulaminu',
    paragraphs: [
      'Fundacja może zmienić regulamin. Obowiązuje wersja opublikowana w serwisie w dniu korzystania z niego.',
    ],
  },
];
