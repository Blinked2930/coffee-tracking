import React, { useState } from 'react';
import { X } from 'lucide-react';
import { User } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { supabase } from '../lib/supabase';
import { NEW_PIN_LENGTH, loginEmail, loginPassword } from '../lib/account';

interface Props {
  user: User;
  onClose: () => void;
}

const text = {
  en: {
    title: 'Change PIN',
    current: 'Current PIN',
    next: `New PIN (${NEW_PIN_LENGTH} digits)`,
    again: 'New PIN again',
    save: 'Save new PIN',
    close: 'Close',
    done: 'Your PIN is changed. Your other devices will need it to log in again.',
    short: `The new PIN needs ${NEW_PIN_LENGTH} digits.`,
    differ: "The new PINs don't match.",
    same: 'Choose a PIN you are not using now.',
    wrong: 'The current PIN is wrong.',
    failed: "Couldn't change your PIN. Check your connection and try again.",
  },
  sq: {
    title: 'Ndrysho PIN-in',
    current: 'PIN-i aktual',
    next: `PIN-i i ri (${NEW_PIN_LENGTH} shifra)`,
    again: 'PIN-i i ri përsëri',
    save: 'Ruaj PIN-in e ri',
    close: 'Mbyll',
    done: 'PIN-i u ndryshua. Pajisjet e tjera do ta kërkojnë për të hyrë përsëri.',
    short: `PIN-i i ri duhet të ketë ${NEW_PIN_LENGTH} shifra.`,
    differ: 'PIN-et e reja nuk përputhen.',
    same: 'Zgjidhni një PIN që nuk po e përdorni tani.',
    wrong: 'PIN-i aktual është i pasaktë.',
    failed: 'PIN-i nuk u ndryshua. Kontrolloni lidhjen dhe provoni përsëri.',
  },
};

export default function ChangePinModal({ user, onClose }: Props) {
  const { lang } = useLanguage();
  const t = text[lang];
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isDone, setIsDone] = useState(false);

  const save = async () => {
    if (next.length !== NEW_PIN_LENGTH) return t.short;
    if (next !== again) return t.differ;
    if (next === current) return t.same;

    const { data } = await supabase.from('users').select('username').eq('id', user.id).single();
    if (!data?.username) return t.failed;

    const check = await supabase.auth.signInWithPassword({
      email: loginEmail(data.username),
      password: loginPassword(current),
    });
    if (check.error) return check.error.status === 400 ? t.wrong : t.failed;

    const change = await supabase.auth.updateUser({ password: loginPassword(next) });
    if (change.error) return t.failed;

    await supabase.auth.signOut({ scope: 'others' });
    return '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsSaving(true);
    const problem = await save().catch(() => t.failed);
    setIsSaving(false);
    if (problem) setError(problem);
    else setIsDone(true);
  };

  const field = (label: string, value: string, onChange: (v: string) => void, autoComplete: string) => (
    <label className="block text-sm font-bold text-gray-600">
      {label}
      <input
        type="password"
        inputMode="numeric"
        autoComplete={autoComplete}
        maxLength={NEW_PIN_LENGTH}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
        required
        className="mt-1 w-full px-5 py-3 rounded-2xl bg-gray-50 border border-gray-100 focus:bg-white focus:border-amber-300 focus:ring-4 focus:ring-amber-500/10 outline-none text-center tracking-[0.6em] text-xl font-black text-gray-900"
      />
    </label>
  );

  return (
    <div className="fixed inset-0 bg-gray-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
      <div role="dialog" aria-modal="true" aria-label={t.title} className="bg-white rounded-[2rem] p-6 w-full max-w-sm shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xl font-black text-gray-900">{t.title}</h2>
          <button onClick={onClose} aria-label={t.close} className="w-10 h-10 bg-gray-50 rounded-full flex items-center justify-center text-gray-500">
            <X size={18} />
          </button>
        </div>

        {isDone ? (
          <p role="status" className="text-sm font-medium text-gray-700 leading-relaxed">{t.done}</p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {field(t.current, current, setCurrent, 'current-password')}
            {field(t.next, next, setNext, 'new-password')}
            {field(t.again, again, setAgain, 'new-password')}
            {error && <p role="alert" className="text-sm font-bold text-red-600">{error}</p>}
            <button
              type="submit"
              disabled={isSaving}
              className="w-full h-14 rounded-2xl bg-amber-500 text-amber-950 font-black active:scale-[0.98] transition-all disabled:opacity-50"
            >
              {t.save}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
