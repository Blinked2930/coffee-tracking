import { useState, type FormEvent } from 'react';
import { KeyRound, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { supabase } from '../lib/supabase';

export default function ChangePinModal({ onClose }: { onClose: () => void }) {
  const { lang } = useLanguage();
  const say = (en: string, sq: string) => (lang === 'sq' ? sq : en);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [message, setMessage] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isDone, setIsDone] = useState(false);

  const save = async () => {
    if (!/^\d{4}$/.test(next)) return say('The new PIN must be 4 digits.', 'PIN-i i ri duhet të ketë 4 shifra.');
    if (next !== repeat) return say('The new PINs don\'t match.', 'PIN-et e reja nuk përputhen.');
    if (next === current) return say('Choose a PIN you haven\'t been using.', 'Zgjidhni një PIN tjetër nga ai aktual.');

    const failed = say('Something went wrong. Please try again.', 'Diçka shkoi keq. Provoni përsëri.');
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user.email) return say('Please log out and back in first.', 'Ju lutemi dilni dhe hyni përsëri.');

    // Signing in again proves that it's really them, not someone holding their phone.
    const { error: wrong } = await supabase.auth.signInWithPassword({ email: session.user.email, password: `${current}kafe` });
    if (wrong) return wrong.status === 400 ? say('The current PIN is wrong.', 'PIN-i aktual është i pasaktë.') : failed;

    const { error } = await supabase.auth.updateUser({ password: `${next}kafe` });
    if (error) return failed;

    // Anyone who got in with the old PIN is signed out.
    await supabase.auth.signOut({ scope: 'others' });
    setIsDone(true);
    return '';
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setMessage(await save());
    setIsSaving(false);
  };

  const field = (label: string, value: string, onChange: (pin: string) => void, autoComplete: string) => (
    <label className="block">
      <span className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 text-center">{label}</span>
      <input
        type="password"
        inputMode="numeric"
        maxLength={4}
        autoComplete={autoComplete}
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-full px-5 py-3 rounded-2xl bg-gray-50 border border-transparent focus:bg-white focus:border-amber-200 focus:ring-4 focus:ring-amber-500/10 outline-none transition-all text-center tracking-[1em] text-xl font-black text-gray-900"
        required
      />
    </label>
  );

  return (
    <div className="fixed inset-0 bg-gray-900/40 backdrop-blur-md z-[200] flex items-center justify-center p-6 overflow-y-auto">
      <div role="dialog" aria-label={say('Change PIN', 'Ndrysho PIN-in')} className="bg-white rounded-[2.5rem] p-8 max-w-sm w-full shadow-2xl relative my-auto animate-in zoom-in-95 duration-200">
        <button onClick={onClose} aria-label={say('Close', 'Mbyll')} className="absolute top-4 right-4 w-11 h-11 bg-gray-50 rounded-full flex items-center justify-center text-gray-400 active:scale-95 transition-all">
          <X size={16} />
        </button>
        <h2 className="text-2xl font-black text-gray-900 mb-6 tracking-tight text-center flex items-center justify-center gap-2">
          <KeyRound size={22} className="text-amber-500" /> {say('Change PIN', 'Ndrysho PIN-in')}
        </h2>

        {isDone ? (
          <p role="status" className="text-sm text-gray-600 text-center font-medium">
            {say('Your PIN is changed. Your other devices will need the new one.', 'PIN-i u ndryshua. Pajisjet e tjera do të kërkojnë PIN-in e ri.')}
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {field(say('Current PIN', 'PIN-i aktual'), current, setCurrent, 'current-password')}
            {field(say('New PIN', 'PIN-i i ri'), next, setNext, 'new-password')}
            {field(say('New PIN again', 'PIN-i i ri përsëri'), repeat, setRepeat, 'new-password')}
            {message && <p role="alert" className="text-sm text-red-600 text-center font-medium">{message}</p>}
            <button type="submit" disabled={isSaving} className="w-full py-4 bg-amber-400 text-amber-950 rounded-2xl font-black uppercase tracking-widest active:scale-95 transition-all text-xs disabled:opacity-50">
              {say('Save', 'Ruaj')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
