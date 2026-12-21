import { useRef } from 'react';
import { FaDownload, FaFileCirclePlus, FaUpload } from 'react-icons/fa6';
import { useConfirm, useToast } from '../../components/ui/Feedback';
import { getErrorMessage } from '../../lib/utils/errors';
import { download } from '../export';
import {
  emptyProject,
  MAX_PROJECT_BYTES,
  projectToJson,
  readProject,
  replaceProject,
} from '../storage';

/** Jeden plik projektu: wszystkie dane ze wszystkich narzędzi. */
export default function ProjectBar({
  hasData,
  onChanged,
}: Readonly<{ hasData: boolean; onChanged: () => void }>) {
  const fileRef = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const confirm = useConfirm();

  const save = () => {
    const name = `zaplon-projekt-${new Date().toISOString().slice(0, 10)}.json`;
    download(name, new Blob([projectToJson()], { type: 'application/json' }));
  };

  const load = async (file: File | undefined) => {
    if (!file) return;
    try {
      if (file.size > MAX_PROJECT_BYTES) throw new Error('Plik jest większy niż 5 MB.');
      const data = readProject(await file.text());
      if (hasData && !(await confirm('Wczytać plik? Zastąpi dane we wszystkich narzędziach.')))
        return;
      if (!replaceProject(data)) throw new Error('Przeglądarka nie pozwoliła zapisać projektu.');
      onChanged();
      toast('Wczytano projekt.', 'success');
    } catch (error) {
      toast(getErrorMessage(error), 'error');
    }
  };

  const startEmpty = async () => {
    if (
      hasData &&
      !(await confirm('Usunąć dane ze wszystkich narzędzi i zacząć pusty projekt?', {
        confirmLabel: 'Usuń dane',
      }))
    )
      return;
    if (!replaceProject(emptyProject())) {
      toast('Przeglądarka nie pozwoliła zapisać zmian.', 'error');
      return;
    }
    onChanged();
    toast('Formularze są puste.', 'success');
  };

  return (
    <section className="card panel-warm p-5 md:p-6" aria-labelledby="project-heading">
      <h2 id="project-heading" className="font-heading text-xl font-semibold">
        Twój projekt w jednym pliku
      </h2>
      <p className="muted mt-1 max-w-3xl text-sm">
        Dane są tylko w tej przeglądarce. Pobierz plik, żeby zrobić kopię, przenieść pracę na inne
        urządzenie albo przekazać ją zespołowi.
      </p>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <button type="button" className="btn btn-primary" disabled={!hasData} onClick={save}>
          <FaDownload aria-hidden="true" /> Pobierz plik projektu
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => fileRef.current?.click()}
        >
          <FaUpload aria-hidden="true" /> Wczytaj plik projektu
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => void startEmpty()}>
          <FaFileCirclePlus aria-hidden="true" /> Nowy pusty projekt
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            void load(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
    </section>
  );
}
