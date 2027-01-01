import { useMemo, useState, useEffect } from 'react';
import { User, KafeLog } from '../types';
import { LogOut, Globe, KeyRound, Coffee, Clock, Zap, MessageCircle, MapPin, Pencil, Share as ShareIcon } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import EditKafeModal from './EditKafeModal';
import ReactionBar from './ReactionBar';
import CommentsDrawer from './CommentsDrawer';
import ChangePinModal from './ChangePinModal';
import { supabase } from '../lib/supabase';

interface ProfileProps {
  user: User;
  getUserMap: (id: string) => User | undefined;
  onLogout: () => void;
}

export default function Profile({ user, getUserMap, onLogout }: ProfileProps) {
  const { lang, toggleLang } = useLanguage();
  const [editingLog, setEditingLog] = useState<KafeLog | null>(null);
  const [commentingOnLog, setCommentingOnLog] = useState<KafeLog | null>(null);
  const [userLogs, setUserLogs] = useState<KafeLog[]>([]);
  const [isChangingPin, setIsChangingPin] = useState(false);
  const [globalRank, setGlobalRank] = useState<number | null>(null);

  useEffect(() => {
    // Fetch global rank
    const cachedGlobal = localStorage.getItem('kafe_leaderboard_global');
    if (cachedGlobal) {
      const scores = JSON.parse(cachedGlobal);
      const rankIndex = scores.findIndex((s: any) => s.user_id === user.id);
      setGlobalRank(rankIndex !== -1 ? rankIndex + 1 : 0);
    } else {
      supabase.from('leaderboard_scores').select('*').order('total_kafes', { ascending: false }).then(({ data }) => {
        if (data) {
          const rankIndex = data.findIndex((s: any) => s.user_id === user.id);
          setGlobalRank(rankIndex !== -1 ? rankIndex + 1 : 0);
        }
      });
    }

    supabase.from('kafes')
      .select('*, comments(count)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (data) {
          const formatted = data.map((item: any) => ({
            ...item,
            comment_count: item.comments?.[0]?.count || 0
          }));
          setUserLogs(formatted as KafeLog[]);
        }
      });
  }, [user.id]);

  const handleUpdateCommentCount = (kafeId: string, delta: number) => {
    setUserLogs(prev => prev.map(l => l.id === kafeId ? { ...l, comment_count: Math.max(0, (l.comment_count || 0) + delta) } : l));
  };

  const handleShare = async () => {
    const shareData = {
      title: 'Kafe Tracker',
      text: lang === 'sq' ? 'Eja të rregjistrojmë kafet bashkë në Kafe ☕️' : 'Come track coffees with me on Kafe ☕️',
      url: 'https://kafe.emmettfrett.com'
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
      } catch (err) {
        console.error('Error sharing:', err);
      }
    } else {
      navigator.clipboard.writeText('https://kafe.emmettfrett.com');
      alert(lang === 'sq' ? 'Linku u kopjua!' : 'Link copied to clipboard!');
    }
  };

  const insights = useMemo(() => {
    const total = userLogs.length;

    const typeCounts = userLogs.reduce((acc, log) => {
      acc[log.type] = (acc[log.type] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    const favoriteType = Object.entries(typeCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Unknown';

    const hourCounts = userLogs.reduce((acc, log) => {
      const date = new Date(log.created_at);
      const hour = date.getHours();
      acc[hour] = (acc[hour] || 0) + 1;
      return acc;
    }, {} as Record<number, number>);

    let peakHourStr = '--:--';
    if (Object.keys(hourCounts).length > 0) {
      const peakHour = parseInt(Object.entries(hourCounts).sort((a, b) => b[1] - a[1])[0][0]);
      const ampm = peakHour >= 12 ? 'PM' : 'AM';
      const formattedHour = peakHour % 12 || 12;
      peakHourStr = `${formattedHour}:00 ${ampm}`;
    }

    return { total, favoriteType, peakHourStr };
  }, [userLogs]);

  const displayUsername = (user as any).username || user.name.toLowerCase().replace(/\s/g, '');

  const joinDateStr = user.created_at
    ? new Date(user.created_at).toLocaleDateString(lang === 'sq' ? 'sq-AL' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' })
    : null;

  return (
    <div className="px-4 pt-8 pb-24 max-w-lg mx-auto bg-gray-50 min-h-screen">

      <div className="flex flex-col items-center mb-8 relative">
        <div className="w-24 h-24 rounded-[2rem] bg-gradient-to-tr from-amber-400 to-amber-500 text-white font-black flex items-center justify-center text-4xl shadow-lg shadow-amber-500/20 border-4 border-white mb-4 rotate-3 relative">
          {insights.total >= 100 && (
            <div className="absolute -top-3 -right-3 w-10 h-10 bg-gradient-to-br from-yellow-300 via-yellow-400 to-amber-500 rounded-full border-2 border-white shadow-sm flex items-center justify-center transform rotate-12 z-10" title="Kafe Legend">
              <span className="text-xl drop-shadow-sm">👑</span>
            </div>
          )}
          {user.name.charAt(0)}
        </div>
        <h1 className="text-3xl font-black text-gray-900 tracking-tight mt-2 leading-none">{user.name}</h1>
        <p className="font-bold text-gray-400 text-sm mt-1 tracking-wide">@{displayUsername}</p>

        {joinDateStr && (
          <p className="text-xs font-bold text-gray-400 mt-1 flex items-center gap-1">
            <Clock size={12} className="text-gray-300" />
            {lang === 'sq' ? 'U bashkua në ' : 'Joined '} {joinDateStr}
          </p>
        )}

        {globalRank !== null && (
          <p className="text-xs font-bold text-amber-500 mt-1 flex items-center gap-1">
            <Globe size={12} />
            {insights.total === 0 
              ? (lang === 'sq' ? 'I Paklasifikuar' : 'Unranked') 
              : `Global Rank: #${globalRank}`}
          </p>
        )}

        <div className="flex items-center gap-2 mt-3">
          <p className="font-bold text-amber-600 uppercase tracking-widest text-xs">
            {insights.total} {lang === 'sq' ? 'Kafe të rregjistruara' : 'Kafes Logged'}
          </p>
          {insights.total >= 100 && (
            <span className="px-2 py-0.5 bg-gradient-to-r from-yellow-100 to-amber-100 text-amber-800 text-[9px] font-black rounded-full border border-yellow-200/50 uppercase tracking-widest shadow-sm">
              Legend
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-8">
        <div className="bg-white p-4 rounded-3xl border border-gray-100 shadow-sm flex flex-col items-center justify-center text-center gap-2">
          <div className="w-10 h-10 bg-blue-50 text-blue-500 rounded-full flex items-center justify-center">
            <Coffee size={20} />
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-widest text-gray-400 font-bold mb-0.5">
              {lang === 'sq' ? 'Zgjedhja Top' : 'Top Choice'}
            </p>
            <p className="font-black text-gray-800 capitalize leading-tight">{insights.favoriteType.replace(/_/g, ' ')}</p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-3xl border border-gray-100 shadow-sm flex flex-col items-center justify-center text-center gap-2">
          <div className="w-10 h-10 bg-purple-50 text-purple-500 rounded-full flex items-center justify-center">
            <Zap size={20} className="fill-purple-500 text-purple-500" />
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-widest text-gray-400 font-bold mb-0.5">
              {lang === 'sq' ? 'Ora e Pikut' : 'Power Hour'}
            </p>
            <p className="font-black text-gray-800 capitalize leading-tight">{insights.peakHourStr}</p>
          </div>
        </div>
      </div>

      <div className="space-y-3 mb-8">
        {/* NEW NATIVE SHARE BUTTON */}
        <button
          onClick={handleShare}
          className="w-full flex items-center justify-center gap-2 px-6 py-4 bg-gradient-to-r from-amber-400 to-amber-500 text-amber-950 rounded-2xl font-black uppercase tracking-widest active:scale-95 transition-all shadow-md shadow-amber-500/20 text-xs"
        >
          <ShareIcon size={16} className="opacity-80" />
          {lang === 'sq' ? 'Fto miq' : 'Invite Friends'}
        </button>

        <button
          onClick={toggleLang}
          className="w-full flex items-center justify-between px-6 py-4 bg-white border border-gray-100 shadow-sm rounded-2xl active:scale-95 transition-all"
        >
          <span className="font-black text-gray-700 text-sm uppercase tracking-widest">
            {lang === 'sq' ? 'Gjuha' : 'Language'}
          </span>
          <div className="flex items-center gap-2 text-amber-600 font-bold uppercase tracking-wider text-sm bg-amber-50 px-3 py-1 rounded-full">
            {lang} <Globe size={16} />
          </div>
        </button>

        <button
          onClick={() => setIsChangingPin(true)}
          className="w-full flex items-center justify-between px-6 py-4 bg-white border border-gray-100 shadow-sm rounded-2xl active:scale-95 transition-all"
        >
          <span className="font-black text-gray-700 text-sm uppercase tracking-widest">
            {lang === 'sq' ? 'Ndrysho PIN-in' : 'Change PIN'}
          </span>
          <KeyRound size={16} className="text-amber-600" />
        </button>

        <button
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 px-6 py-4 bg-red-50 text-red-600 rounded-2xl font-black uppercase tracking-widest active:scale-95 transition-all text-xs"
        >
          <LogOut size={16} /> {lang === 'sq' ? 'Dilni' : 'Log Out'}
        </button>
      </div>

      <div>
        <h3 className="text-lg font-black text-gray-900 mb-4 px-2 flex items-center gap-2">
          <Clock size={18} className="text-gray-400" />
          {lang === 'sq' ? 'Historia Ime' : 'My Recent History'}
        </h3>

        <div className="space-y-5">
          {userLogs.length === 0 ? (
            <div className="text-center p-8 bg-white rounded-3xl border border-dashed border-gray-200 text-gray-400 text-sm font-medium">
              {lang === 'sq' ? 'Rregjistroni kafen tuaj të parë!' : 'Go log your first Kafe!'}
            </div>
          ) : (
            userLogs.map((log) => {
              const date = new Date(log.created_at);
              const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
              const dateStr = date.toLocaleDateString([], { month: 'short', day: 'numeric' });

              return (
                <div
                  key={log.id}
                  className="bg-white p-5 rounded-[2rem] shadow-sm border border-gray-100/80 flex flex-col w-full"
                >
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="px-3 py-1.5 bg-amber-50 rounded-lg border border-amber-100/50 inline-flex">
                        <p className="text-[10px] font-black text-amber-700 uppercase tracking-widest">
                          {(log.type || 'unknown').replace(/_/g, ' ')}
                        </p>
                      </div>
                      <span className="text-[11px] font-bold text-gray-400">
                        {dateStr} • {timeStr}
                      </span>
                    </div>

                    <button onClick={() => setEditingLog(log)} className="shrink-0 text-gray-300 hover:text-amber-500 p-2 -mt-2 -mr-2 active:scale-95 transition-transform">
                      <Pencil size={14} />
                    </button>
                  </div>

                  {log.location && (
                    <div className="flex items-center gap-1.5 mb-4 text-[11px] text-gray-500 font-bold">
                      <MapPin size={14} className="shrink-0 text-amber-500" />
                      <span className="truncate">{log.location}</span>
                    </div>
                  )}

                  {log.photo_url && (
                    <div className="mb-4 overflow-hidden rounded-2xl border border-gray-100/80 shadow-sm">
                      <img
                        src={log.photo_url}
                        alt="Kafe moment"
                        className="w-full h-auto max-h-72 object-cover"
                        loading="lazy"
                      />
                    </div>
                  )}

                  {log.notes && (
                    <p className="mb-4 text-sm text-gray-600 italic bg-gray-50 p-4 rounded-2xl border border-gray-100 leading-relaxed font-medium">
                      "{log.notes}"
                    </p>
                  )}

                  <ReactionBar kafeId={log.id} currentUser={user} />

                  <div className="flex items-center gap-6 mt-1 pt-4 border-t border-gray-50">
                    <button
                      onClick={() => setCommentingOnLog(log)}
                      className="flex items-center gap-1.5 text-gray-400 hover:text-amber-500 transition-colors active:scale-95 group"
                    >
                      <MessageCircle size={18} className="group-hover:fill-amber-50 transition-all" />
                      <span className="text-sm font-bold">{(log as any).comment_count || 0}</span>
                    </button>

                    {log.rating ? (
                      <div className="flex flex-wrap items-center gap-0.5">
                        {[...Array(log.rating)].map((_, i) => (
                          <span key={i} className="text-[1.1rem] drop-shadow-sm leading-none">☕️</span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-gray-300 font-medium italic">
                        {lang === 'sq' ? 'Pa vlerësim' : 'Unrated'}
                      </span>
                    )}
                  </div>

                </div>
              );
            })
          )}
        </div>
      </div>

      {isChangingPin && <ChangePinModal user={user} onClose={() => setIsChangingPin(false)} />}

      {editingLog && <EditKafeModal log={editingLog} onClose={() => setEditingLog(null)} />}

      {commentingOnLog && (
        <CommentsDrawer
          log={commentingOnLog}
          currentUser={user}
          getUserMap={getUserMap}
          onClose={() => setCommentingOnLog(null)}
          onUpdateCount={(delta) => handleUpdateCommentCount(commentingOnLog.id, delta)}
        />
      )}
    </div>
  );
}