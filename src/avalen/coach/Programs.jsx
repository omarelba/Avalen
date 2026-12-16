// The coach's reusable templates: training programmes (create, edit, duplicate, assign,
// delete) and weekly nutrition plans (create, edit, duplicate, delete). Clients start from
// them on their Plan and Nutrition tabs.
import { useEffect, useState } from 'react';
import { Check, FileText, Plus, Search } from 'lucide-react';
import { useApp } from '../context.js';
import { useWorkspaceSave } from '../workspace-save.js';
import { defaultProgram } from '../seed.js';
import { dayKey, decision, offsetDay, shortDate, uid } from '../store.js';
import { WEEKDAYS, applyProgramTemplate } from '../plan-week.js';
import { libraryWithCatalogue } from '../exercise-catalogue.js';
import { Avatar, Button, Empty, Field, Heading, IconButton, Modal, Notice, SectionHead, Tabs } from '../ui.jsx';
import { NutritionTemplateEditor } from './NutritionEditor.jsx';
import { t } from '../i18n.js';
import { ProgramEditor } from './ProgramEditor.jsx';
import { warningHaptic } from '../haptics.js';

const blankNutritionTemplate = () => ({ id: uid(), name: '', mode: 'Flexible', days: WEEKDAYS.map(() => ({ kcal: '', p: '', c: '', f: '', meals: [] })) });

// The coach's weekly nutrition templates, each with its calories from Monday to Sunday.
function NutritionTemplates({ templates, onEdit, deleteControl }) {
  if (!templates.length) return <Empty art="nutrition-templates" icon={FileText} title={t('Reusable nutrition plans.')} detail={t('Create a weekly nutrition template once, then load it for any client from their Nutrition tab and adjust it for them.')} action={<Button onClick={() => onEdit(blankNutritionTemplate())}>{t('Create nutrition template')} <Plus size={16} /></Button>} />;
  return <div className="client-grid">
    {templates.map((tpl) => {
      const kcal = tpl.days.map((d) => Number(d.kcal) || 0), low = Math.min(...kcal), high = Math.max(...kcal);
      return <section className="card" key={tpl.id}>
        <span className="eyebrow">{tpl.mode === 'Structured' ? t('Meal plan') : t('Macro plan')}</span>
        <h2>{tpl.name}</h2>
        <p>{low === high ? t('{kcal} kcal every day', { kcal: low.toLocaleString() }) : t('{low}–{high} kcal across the week', { low: low.toLocaleString(), high: high.toLocaleString() })}</p>
        <div className="button-row">
          <Button small secondary onClick={() => onEdit(structuredClone(tpl))}>{t('Edit')}</Button>
          <button className="text-link" onClick={() => onEdit({ ...structuredClone(tpl), id: uid(), name: `${tpl.name} · copy` })}>{t('Duplicate')}</button>
          {deleteControl(tpl.id)}
        </div>
      </section>;
    })}
  </div>;
}

// What tells two clients with the same name apart, from details the coach already sees:
// their email, otherwise their current programme.
export function clientDetail(client) {
  return client.email || t('{program} · joined {date}', { program: t(client.program?.name || 'No program'), date: client.created ? shortDate(client.created.slice(0, 10)) : '—' });
}

// A searchable list of clients for choosing who receives a programme. Each row is a radio
// whose value is the client's id, so two people with the same name stay separate choices.
function ClientPicker({ clients, value, onChange }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = q ? clients.filter(c => `${c.name} ${c.email || ''}`.toLowerCase().includes(q)) : clients;
  return <fieldset className="client-picker">
    <legend>{t('Client')}</legend>
    {clients.length > 6 || q ? <label className="client-picker-search"><Search size={17} aria-hidden="true"/><input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={t('Search clients')} aria-label={t('Search clients')}/></label> : null}
    <div className="client-picker-list" role="radiogroup" aria-label={t('Client')}>
      {shown.map(c => <label key={c.id} className={`client-picker-row ${c.id === value ? 'is-selected' : ''}`}>
        <input type="radio" name="assign-client" value={c.id} checked={c.id === value} onChange={() => onChange(c.id)}/>
        <Avatar name={c.name} photo={c.photo}/>
        <span><b><bdi dir="auto">{t(c.name)}</bdi></b><small><bdi dir="auto">{clientDetail(c)}</bdi></small></span>
        <Check size={18} className="client-picker-check" aria-hidden="true"/>
      </label>)}
      {!shown.length && <p className="client-picker-empty">{t('No clients match “{query}”.', { query })} <button type="button" className="text-link" onClick={() => setQuery('')}>{t('Clear search')}</button></p>}
    </div>
  </fieldset>;
}

export function Programs() {
  const { data, update, subtab, setSubtab } = useApp();
  const {save, saving, error:saveError} = useWorkspaceSave();
  // Home's "Create program" quick action opens the builder straight away.
  const [editing, setEditing] = useState(() => (subtab === 'Create' ? defaultProgram() : null)),
    [assign, setAssign] = useState(null),
    [nutritionEditing, setNutritionEditing] = useState(null),
    [clientId, setClientId] = useState(data.clients[0]?.id || '');
  useEffect(() => { if (!editing && subtab === 'Create') setSubtab(''); }, [editing]);
  const programs = data.templates || [];
  const [kind, setKind] = useState('Training'), [confirming, setConfirming] = useState(null);
  const remove = async (list, id) => { if (await save((d) => { d[list] = (d[list] || []).filter((x) => x.id !== id); })) { warningHaptic(); setConfirming(null); } };
  const deleteControl = (list, id) => confirming === id
    ? <span className="template-delete-confirm"><span>{t('Delete this template?')}</span><button className="text-link red" disabled={saving} onClick={() => remove(list, id)}>{t('Delete')}</button><button className="text-link" disabled={saving} onClick={() => setConfirming(null)}>{t('Keep')}</button></span>
    : <button className="text-link" onClick={() => setConfirming(id)}>{t('Delete')}</button>;
  return (
    <>
      <Heading
        title={t('Programs')}
        action={
          <IconButton
            label={kind === 'Nutrition' ? t('Create nutrition template') : t('Create program')}
            onClick={() => (kind === 'Nutrition' ? setNutritionEditing(blankNutritionTemplate()) : setEditing(defaultProgram()))}
          >
            <Plus size={21} />
          </IconButton>
        }
      />
      <Tabs label="Template type" items={['Training', 'Nutrition']} value={kind} onChange={(value) => { setKind(value); setConfirming(null); }} />
      {kind === 'Nutrition' && <NutritionTemplates templates={data.nutritionTemplates || []} onEdit={setNutritionEditing} deleteControl={(id) => deleteControl('nutritionTemplates', id)} />}
      {kind === 'Training' && <>
      <div className="client-grid">
        {programs.map((p) => (
          <section className="card" key={p.id}>
            <span className="eyebrow">{t('{weeks} WEEKS · {length} DAYS', { weeks: p.weeks, length: p.days.length })}</span>
            <h2>{t(p.name)}</h2>
            <p>{p.phase}</p>
            <div className="button-row">
              <Button
                small
                secondary
                onClick={() => setEditing(structuredClone(p))}
              >
                {t('Edit')}
              </Button>
              <Button small onClick={() => setAssign(p)}>
                {t('Assign')}
              </Button>
              <button
                className="text-link"
                onClick={() =>
                  setEditing({
                    ...structuredClone(p),
                    id: uid(),
                    name: p.name + " · copy",
                  })
                }
              >
                {t('Duplicate')}
              </button>
              {deleteControl('templates', p.id)}
            </div>
          </section>
        ))}
      </div>
      {!programs.length && (
        <Empty
          icon={FileText}
          title={t('Your coaching method, repeatable.')}
          detail={t('Create a reusable template, then assign it to a client. Their copy can be adjusted independently.')}
          action={
            <Button onClick={() => setEditing(defaultProgram())}>
              {t('Create your first program')} <Plus size={16} />
            </Button>
          }
        />
      )}
      </>}
      {saveError && !assign && <p className="error" role="alert">{saveError}</p>}
      <section className="card">
        <SectionHead
          title={t('Exercise library')}
          action={<span className="pill">{t('{length} movements', { length: libraryWithCatalogue(data.library).length })}</span>}
        />
        <p className="muted">
          {t('The program builder includes sets, reps, load, rest, tempo, RPE, RIR and coaching notes for every movement.')}
        </p>
      </section>
      {nutritionEditing && (
        <NutritionTemplateEditor
          template={nutritionEditing}
          onClose={() => setNutritionEditing(null)}
          onSave={async (tpl) => {
            const result = await update((d) => {
              d.nutritionTemplates = (d.nutritionTemplates || []).filter((x) => x.id !== tpl.id);
              d.nutritionTemplates.push(tpl);
            });
            if (result?.error) throw new Error(result.error);
            setNutritionEditing(null);
          }}
        />
      )}
      {editing && (
        <ProgramEditor
          program={editing}
          onClose={() => setEditing(null)}
          onSave={async(p) => {
            const result=await update((d) => {
              d.templates = d.templates.filter((t) => t.id !== p.id);
              d.templates.push(p);
            });
            if(result?.error)throw new Error(result.error);
            setEditing(null);
          }}
        />
      )}
      {assign && (
        <Modal title={t('Assign program')} onClose={() => setAssign(null)} canClose={!saving}>
          <fieldset className="save-fields" disabled={saving}>
          <ClientPicker clients={data.clients} value={clientId} onChange={setClientId}/>
          {data.clients.some(c => c.id === clientId) && <p className="assign-recipient" aria-live="polite">{t('Assigning {program} to', { program: assign.name })} <bdi dir="auto">{t(data.clients.find(c => c.id === clientId).name)}</bdi> <small>{clientDetail(data.clients.find(c => c.id === clientId))}</small></p>}
          <Notice>{t('This replaces the client’s current plan and follows the program’s week for the full {weeks} weeks, starting today. Completed workout history is kept.', { weeks: assign.weeks })}</Notice>
          <Button
            onClick={async () => {
              if (!await save((d) => {
                const c = applyProgramTemplate(d, clientId, assign, dayKey());
                decision(d, c.id, "Program assigned", assign.name);
              })) return;
              setAssign(null);
            }}
          >
            {saving ? t('Assigning program…') : t('Confirm assignment')}
          </Button>
          {saveError && <p className="error" role="alert">{saveError}</p>}
          </fieldset>
        </Modal>
      )}
    </>
  );
}

