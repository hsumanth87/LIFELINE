import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Bell,
  BellOff,
  Edit2,
  Phone,
  Plus,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type { TrustedContact } from '../models/types';
import { validateContactInput } from '../utils/safetyLogic';

interface ContactsScreenProps {
  contacts: TrustedContact[];
  onAddContact: (input: {
    name: string;
    phone: string;
    relationship: string;
    notifyOnSos: boolean;
  }) => Promise<void>;
  onUpdateContact: (
    id: string,
    input: { name: string; phone: string; relationship: string; notifyOnSos: boolean }
  ) => Promise<void>;
  onDeleteContact: (id: string) => Promise<void>;
}

const RELATIONSHIPS = ['Family', 'Partner', 'Friend', 'Physician', 'Colleague', 'Neighbor'];

export function ContactsScreen({
  contacts,
  onAddContact,
  onUpdateContact,
  onDeleteContact,
}: ContactsScreenProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [relationship, setRelationship] = useState('Family');
  const [notifyOnSos, setNotifyOnSos] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const selectedCount = contacts.filter((c) => c.notifyOnSos).length;

  const openAddForm = () => {
    setEditingId(null);
    setName('');
    setPhone('');
    setRelationship('Family');
    setNotifyOnSos(true);
    setFieldErrors({});
    setSubmitError(null);
    setFormOpen(true);
  };

  const openEditForm = (contact: TrustedContact) => {
    setEditingId(contact.id);
    setName(contact.name);
    setPhone(contact.phone);
    setRelationship(contact.relationship);
    setNotifyOnSos(contact.notifyOnSos);
    setFieldErrors({});
    setSubmitError(null);
    setFormOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const errors = validateContactInput({ name, phone, relationship });
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setSaving(true);
    setSubmitError(null);
    try {
      const payload = {
        name: name.trim(),
        phone: phone.trim(),
        relationship: relationship.trim(),
        notifyOnSos,
      };
      if (editingId) {
        await onUpdateContact(editingId, payload);
      } else {
        await onAddContact(payload);
      }
      setFormOpen(false);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save contact.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleNotify = async (contact: TrustedContact) => {
    try {
      await onUpdateContact(contact.id, {
        name: contact.name,
        phone: contact.phone,
        relationship: contact.relationship,
        notifyOnSos: !contact.notifyOnSos,
      });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not update SOS selection.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
        <div>
          <h1 className="text-2xl font-bold text-white">Trusted Emergency Contacts</h1>
          <p className="text-sm text-slate-400 mt-1">
            {selectedCount} of {contacts.length} contacts selected to receive SOS alerts
          </p>
        </div>

        <button
          type="button"
          onClick={openAddForm}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Add Contact
        </button>
      </div>

      {selectedCount === 0 && (
        <div
          role="alert"
          className="rounded-2xl bg-amber-950/30 border border-amber-800/50 p-4 flex items-start gap-3 text-sm text-amber-200"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            No contacts are enabled for SOS alerts. Enable at least one trusted contact so alerts
            include recipients.
          </span>
        </div>
      )}

      {/* Add / Edit Contact Drawer Card */}
      {formOpen && (
        <section
          aria-label={editingId ? 'Edit Trusted Contact' : 'Add Trusted Contact'}
          className="bg-[#0E1729] border border-slate-700 rounded-3xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white">
              {editingId ? 'Edit Trusted Contact' : 'New Trusted Contact'}
            </h2>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              aria-label="Close contact form"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="contact-name" className="block text-xs font-medium text-slate-300">
                Full Name
              </label>
              <input
                id="contact-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, name: '' }));
                }}
                placeholder="e.g., Jordan Alvarez"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#070D19] border border-slate-800 text-sm text-white focus:outline-none focus:border-slate-500"
              />
              {fieldErrors.name && (
                <p role="alert" className="text-xs text-red-400">
                  {fieldErrors.name}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="contact-phone" className="block text-xs font-medium text-slate-300">
                Phone Number
              </label>
              <input
                id="contact-phone"
                type="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, phone: '' }));
                }}
                placeholder="e.g., +1 415 555 0199"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#070D19] border border-slate-800 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-slate-500"
              />
              {fieldErrors.phone && (
                <p role="alert" className="text-xs text-red-400">
                  {fieldErrors.phone}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="contact-relationship"
                className="block text-xs font-medium text-slate-300"
              >
                Relationship
              </label>
              <select
                id="contact-relationship"
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#070D19] border border-slate-800 text-sm text-white focus:outline-none focus:border-slate-500"
              >
                {RELATIONSHIPS.map((rel) => (
                  <option key={rel} value={rel}>
                    {rel}
                  </option>
                ))}
              </select>
              {fieldErrors.relationship && (
                <p role="alert" className="text-xs text-red-400">
                  {fieldErrors.relationship}
                </p>
              )}
            </div>

            <div className="md:col-span-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
              <label className="inline-flex items-center gap-3 text-sm text-slate-200 cursor-pointer min-h-[44px]">
                <input
                  type="checkbox"
                  checked={notifyOnSos}
                  onChange={(e) => setNotifyOnSos(e.target.checked)}
                  className="w-4 h-4 accent-red-600 rounded"
                />
                <span>Include this contact when SOS alerts are triggered</span>
              </label>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-medium text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-sm font-semibold text-white"
                >
                  {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Save Contact'}
                </button>
              </div>
            </div>

            {submitError && (
              <p role="alert" className="md:col-span-3 text-xs text-red-400">
                {submitError}
              </p>
            )}
          </form>
        </section>
      )}

      {/* Contacts List or Empty State */}
      {contacts.length === 0 ? (
        <div className="bg-[#0E1729] border border-slate-800 rounded-3xl p-10 text-center space-y-3">
          <UserPlus className="w-10 h-10 text-slate-500 mx-auto" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-white">No Trusted Contacts Added</h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Add family members, friends, or medical contacts who should be notified if you trigger
            an SOS alert or miss a safety timer check-in.
          </p>
          <button
            type="button"
            onClick={openAddForm}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Add First Contact
          </button>
        </div>
      ) : (
        <div data-testid="contacts-list" className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {contacts.map((contact) => (
            <article
              key={contact.id}
              className="bg-[#0E1729] border border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-white">{contact.name}</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {contact.relationship}
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span className={contact.notifyOnSos ? 'text-emerald-400' : 'text-slate-500'}>
                      {contact.notifyOnSos ? 'SOS Active' : 'SOS Paused'}
                    </span>
                  </p>
                  <p className="text-sm font-mono tabular-nums text-slate-200 mt-2">
                    {contact.phone}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleNotify(contact)}
                  aria-label={`${contact.notifyOnSos ? 'Disable' : 'Enable'} SOS alerts for ${contact.name}`}
                  className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 border transition-colors ${
                    contact.notifyOnSos
                      ? 'bg-emerald-950/40 border-emerald-700/40 text-emerald-300 hover:bg-emerald-950/60'
                      : 'bg-[#070D19] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {contact.notifyOnSos ? (
                    <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <BellOff className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  {contact.notifyOnSos ? 'Receiving SOS' : 'Excluded'}
                </button>
              </div>

              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
                <a
                  href={`tel:${contact.phone.replace(/\s+/g, '')}`}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#070D19] hover:bg-slate-800 border border-slate-800 text-xs font-medium text-white inline-flex items-center gap-1.5 transition-colors"
                >
                  <Phone className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  Call
                </a>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditForm(contact)}
                    aria-label={`Edit ${contact.name}`}
                    className="min-w-[40px] min-h-[40px] px-3 rounded-xl bg-[#070D19] hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteContact(contact.id)}
                    aria-label={`Delete ${contact.name}`}
                    className="min-w-[40px] min-h-[40px] px-3 rounded-xl bg-[#070D19] hover:bg-red-950/60 border border-slate-800 hover:border-red-800/60 text-xs font-medium text-red-400 inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
