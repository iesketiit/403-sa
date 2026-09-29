import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Crown, Trophy, Check, Drama } from 'lucide-react';
import { ContestState } from '../types';
import { getContest, castContestVote } from '../utils/api';
import { SmartImage } from './SmartImage';
import { sound } from '../utils/soundEngine';

interface ContestVotingProps {
  eventId: string;
}

// Premio al mejor personaje: aparece solo cuando el equipo abre la votación
// en King. Votan (1 vez) quienes ya entraron; al terminar se ve el ganador.
export const ContestVoting: React.FC<ContestVotingProps> = ({ eventId }) => {
  const [contest, setContest] = useState<ContestState | null>(null);
  const [voting, setVoting] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = React.useCallback(async () => {
    const c = await getContest(eventId);
    setContest(c);
  }, [eventId]);

  useEffect(() => {
    load();
    // Durante la noche se revisa cada 20 s (abre, cierra o anuncia ganador).
    const t = window.setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, 20000);
    return () => window.clearInterval(t);
  }, [load]);

  if (!contest || contest.status === 'closed' || !contest.finalists?.length) return null;

  const finished = contest.status === 'finished';
  const winner = finished ? contest.finalists.find(f => f.id === contest.winnerId) : undefined;
  const totalVotes = contest.finalists.reduce((s, f) => s + (f.votes ?? 0), 0);

  const vote = async (id: string) => {
    setVoting(id);
    setError('');
    const { error: err } = await castContestVote(id);
    setVoting(null);
    if (err) {
      setError(err);
      load();
      return;
    }
    sound.playClick();
    setContest(c => (c ? { ...c, myVote: id } : c));
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="p-6 sm:p-8 rounded-2xl border border-gold/40 bg-gradient-to-b from-[#1a0a0c] via-[#0b0304] to-black shadow-[0_0_50px_rgba(212,175,55,0.12)]"
    >
      <div className="flex items-start justify-between gap-3 pb-4 mb-5 border-b border-slate-800">
        <div>
          <span className="flex items-center gap-2 text-[10px] font-marcellus tracking-[0.3em] uppercase text-gold/90">
            {finished ? (
              'Veredicto de la corte'
            ) : (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" /> Votación en vivo
              </>
            )}
          </span>
          <h3 className="font-marcellus text-xl sm:text-2xl text-cream mt-1">{contest.title}</h3>
          {contest.prize && <p className="text-xs text-slate-400 mt-1">Premio: {contest.prize}</p>}
        </div>
        <Trophy className="w-6 h-6 text-gold shrink-0" />
      </div>

      {finished && winner && (
        <div className="mb-6 flex items-center gap-4 p-4 rounded-xl border border-gold/60 bg-gold/10">
          <div className="w-20 h-24 rounded-lg overflow-hidden border border-gold/50 shrink-0 bg-black">
            {winner.photoUrl ? (
              <SmartImage src={winner.photoUrl} transform={{ width: 240, height: 288, resize: 'cover' }} alt={winner.name} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <Crown className="w-8 h-8 text-gold" />
              </div>
            )}
          </div>
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[10px] font-marcellus tracking-[0.3em] uppercase text-gold">
              <Crown className="w-3.5 h-3.5" /> Ganador
            </p>
            <p className="font-marcellus text-xl text-cream truncate">{winner.name}</p>
            {winner.characterName && <p className="text-xs text-slate-300">{winner.characterName}</p>}
          </div>
        </div>
      )}

      {!finished && (
        <p className="text-xs text-slate-400 mb-5">
          {contest.myVote
            ? 'Tu voto quedó registrado. El ganador se anuncia aquí al cerrar la votación.'
            : contest.canVote
              ? 'Elige al mejor personaje de la noche. Tienes un solo voto.'
              : 'Solo pueden votar quienes ya entraron al evento.'}
        </p>
      )}

      {error && <p className="text-xs text-red-400 mb-3">{error}</p>}

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {contest.finalists.map(f => {
          const mine = contest.myVote === f.id;
          const isWinner = finished && f.id === contest.winnerId;
          const pct = finished && totalVotes ? Math.round(((f.votes ?? 0) / totalVotes) * 100) : null;
          const canPress = !finished && contest.canVote && !contest.myVote;
          return (
            <div
              key={f.id}
              className={`relative rounded-xl overflow-hidden border ${
                isWinner ? 'border-gold' : mine ? 'border-gold/60' : 'border-slate-800'
              } bg-black`}
            >
              <div className="aspect-[3/4] bg-[#0d0507]">
                {f.photoUrl ? (
                  <SmartImage src={f.photoUrl} transform={{ width: 420, height: 560, resize: 'cover' }} alt={f.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Drama className="w-10 h-10 text-slate-700" />
                  </div>
                )}
              </div>
              <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black via-black/80 to-transparent">
                <p className="font-marcellus text-sm text-cream truncate">{f.name}</p>
                {f.characterName && <p className="text-[10px] text-slate-300 truncate">{f.characterName}</p>}
                {pct != null && (
                  <p className="text-[10px] text-gold-soft mt-0.5 tabular-nums">
                    {f.votes ?? 0} votos · {pct}%
                  </p>
                )}
                {canPress && (
                  <button
                    onClick={() => vote(f.id)}
                    disabled={voting !== null}
                    className="mt-2 w-full py-1.5 rounded-lg bg-wine hover:bg-wine-bright border border-gold/40 text-[11px] font-marcellus tracking-widest uppercase text-cream disabled:opacity-60"
                  >
                    {voting === f.id ? 'Votando...' : 'Votar'}
                  </button>
                )}
              </div>
              {mine && (
                <span className="absolute top-2 right-2 flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/75 border border-gold/60 text-[9px] font-marcellus tracking-widest uppercase text-gold">
                  <Check className="w-3 h-3" /> Tu voto
                </span>
              )}
              {isWinner && (
                <span className="absolute top-2 left-2 p-1.5 rounded-full bg-black/75 border border-gold">
                  <Crown className="w-3.5 h-3.5 text-gold" />
                </span>
              )}
            </div>
          );
        })}
      </div>
    </motion.div>
  );
};
