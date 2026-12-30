/** Ścieżki pracy: zalecana kolejność narzędzi dla typowego zadania. */
export type Workflow = {
  id: string;
  name: string;
  summary: string;
  steps: { tool: string; why: string }[];
};

export const WORKFLOWS: Workflow[] = [
  {
    id: 'samorzad',
    name: 'Samorząd uczniowski',
    summary: 'Od regulaminu i wyborów po plan pracy i sprawy uczniów.',
    steps: [
      { tool: 'su-regulamin', why: 'Sprawdź, czy samorząd działa na poprawnej podstawie.' },
      { tool: 'su-wybory', why: 'Przeprowadź i udokumentuj wybory.' },
      { tool: 'diagnoza-grupy', why: 'Zbierz potrzeby uczniów i dane na ich potwierdzenie.' },
      { tool: 'su-plan-pracy', why: 'Rozłóż działania na rok szkolny.' },
      { tool: 'raci', why: 'Podziel odpowiedzialność w zespole.' },
      { tool: 'notatka-ze-spotkania', why: 'Zapisuj decyzje i zadania.' },
      { tool: 'su-sprawy', why: 'Śledź zgłoszenia i odpowiadaj uczniom.' },
      { tool: 'su-wniosek', why: 'Przedstaw wniosek lub opinię dyrekcji.' },
      { tool: 'su-budzet', why: 'Prowadź ewidencję pieniędzy.' },
      { tool: 'cykl-pdca', why: 'Po semestrze sprawdź, co poprawić.' },
    ],
  },
  {
    id: 'wniosek',
    name: 'Wniosek o dotację',
    summary: 'Od regulaminu konkursu do kontroli przed wysłaniem.',
    steps: [
      {
        tool: 'analiza-konkursu',
        why: 'Przeczytaj regulamin i zdecyduj, czy projekt pasuje do konkursu.',
      },
      { tool: 'opis-wnioskodawcy', why: 'Pokaż, kto zrealizuje projekt i z jakim doświadczeniem.' },
      { tool: 'diagnoza-grupy', why: 'Potwierdź potrzeby danymi z terenu projektu.' },
      { tool: 'opis-grupy', why: 'Określ, dla kogo jest projekt i ile osób obejmie.' },
      { tool: 'drzewo-problemow', why: 'Uporządkuj przyczyny i skutki.' },
      { tool: 'drzewo-celow', why: 'Przekształć problemy w cele.' },
      { tool: 'cele-smart', why: 'Sprawdź cel główny i cele szczegółowe.' },
      { tool: 'opis-dzialan', why: 'Opisz działania razem z zespołem, który je zrealizuje.' },
      { tool: 'rezultaty', why: 'Rozdziel produkty od rezultatów i ustal pomiar.' },
      { tool: 'logframe', why: 'Zapisz logikę projektu, założenia i weryfikację.' },
      { tool: 'wbs', why: 'Rozbij zakres na zadania.' },
      { tool: 'harmonogram-gantta', why: 'Rozłóż działania w czasie i zostaw zapas.' },
      { tool: 'raci', why: 'Przypisz koordynację, finanse, promocję i wykonanie.' },
      { tool: 'plan-komunikacji', why: 'Zaplanuj rekrutację, promocję i oznaczenie grantodawcy.' },
      { tool: 'rejestr-ryzyk', why: 'Opisz ryzyka i reakcje.' },
      { tool: 'kosztorys', why: 'Wyceń działania po stawkach rynkowych i wskaż źródła.' },
      { tool: 'wklad-wlasny', why: 'Sprawdź wkład własny i limity z regulaminu.' },
      { tool: 'plan-ewaluacji', why: 'Zaplanuj zebranie dowodów rezultatów.' },
      { tool: 'tresc-wniosku', why: 'Napisz odpowiedzi krótko i w limitach znaków.' },
      { tool: 'kontrola-wniosku', why: 'Sprawdź formalności i spójność przed wysłaniem.' },
    ],
  },
  {
    id: 'start',
    name: 'Start projektu',
    summary: 'Ustalenia z zespołem po otrzymaniu finansowania.',
    steps: [
      { tool: 'karta-projektu', why: 'Potwierdź cel, zakres i ograniczenia.' },
      { tool: 'mapa-interesariuszy', why: 'Ustal, kogo projekt dotyczy.' },
      { tool: 'raci', why: 'Przydziel odpowiedzialność.' },
      { tool: 'diagram-projektowy', why: 'Ustal zależności i ścieżkę krytyczną.' },
      { tool: 'kanban', why: 'Przenieś zadania na tablicę.' },
      { tool: 'plan-komunikacji', why: 'Zaplanuj kontakt z odbiorcami.' },
      { tool: 'notatka-ze-spotkania', why: 'Zapisz decyzje ze spotkania startowego.' },
    ],
  },
  {
    id: 'strategia',
    name: 'Strategia organizacji',
    summary: 'Od analizy otoczenia do mierzalnych celów.',
    steps: [
      { tool: 'pestel', why: 'Przeanalizuj otoczenie.' },
      { tool: 'swot', why: 'Zestaw je z mocnymi i słabymi stronami.' },
      { tool: 'tows', why: 'Wyprowadź działania z analizy.' },
      { tool: 'kolo-archetypow', why: 'Określ, jak organizacja mówi do odbiorców.' },
      { tool: 'teoria-zmiany', why: 'Opisz, jak działania prowadzą do zmiany.' },
      { tool: 'okr', why: 'Ustal cele i rezultaty na okres.' },
      { tool: 'karta-kpi', why: 'Zdefiniuj sposób pomiaru.' },
    ],
  },
  {
    id: 'problem',
    name: 'Rozwiązanie problemu',
    summary: 'Przyczyna, wariant działania i sprawdzenie efektu.',
    steps: [
      { tool: 'model-ryby', why: 'Zbierz możliwe przyczyny.' },
      { tool: '5-why', why: 'Dojdź do przyczyny źródłowej.' },
      { tool: 'drzewo-decyzyjne', why: 'Porównaj warianty działania.' },
      { tool: 'cele-smart', why: 'Zapisz cel działania naprawczego.' },
      { tool: 'cykl-pdca', why: 'Wdróż, sprawdź i popraw.' },
    ],
  },
  {
    id: 'zespol',
    name: 'Praca z wolontariuszami',
    summary: 'Kompetencje, rozwój i podział zadań.',
    steps: [
      { tool: 'matryca-kompetencji', why: 'Sprawdź, czego brakuje w zespole.' },
      { tool: 'raci', why: 'Ustal role przy zadaniach.' },
      { tool: 'eisenhower', why: 'Wybierz, co robić najpierw.' },
      { tool: 'model-grow', why: 'Przeprowadź rozmowę rozwojową.' },
      { tool: 'cykl-kolba', why: 'Wyciągnij wnioski z doświadczenia.' },
    ],
  },
  {
    id: 'social',
    name: 'Posty i rolki w mediach społecznościowych',
    summary: 'Od odbiorcy i planu publikacji po hook, kontrolę zgód i analizę wyników.',
    steps: [
      { tool: 'opis-grupy', why: 'Ustal, do kogo mówisz.' },
      { tool: 'kolo-archetypow', why: 'Określ ton wypowiedzi organizacji.' },
      { tool: 'kalendarz-tresci', why: 'Rozplanuj publikacje i osoby odpowiedzialne.' },
      { tool: 'brief-posta', why: 'Napisz post w limicie platformy.' },
      { tool: 'warsztat-hookow', why: 'Wybierz najlepszy początek posta lub rolki.' },
      { tool: 'skrypt-rolki', why: 'Rozpisz rolkę na sceny.' },
      { tool: 'plan-dzwieku', why: 'Dobierz efekty dźwiękowe i zapisz licencje plików.' },
      { tool: 'licznik-znakow', why: 'Sprawdź długość tekstu na każdej platformie.' },
      { tool: 'kontrola-publikacji', why: 'Sprawdź zgody, format i zatwierdzenie.' },
      { tool: 'analiza-postow', why: 'Porównaj wyniki i popraw następne publikacje.' },
    ],
  },
];

export const findWorkflow = (id: string | null): Workflow | undefined =>
  WORKFLOWS.find((w) => w.id === id);
