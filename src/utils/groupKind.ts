// Localidades de grupo (isGroupTier): "Palco" o "Entrada grupal". Funcionan
// igual (precio fijo por N personas, un QR por persona); solo cambia cómo
// se llaman. Sin groupKind = Palco (como siempre).
export type GroupKind = 'palco' | 'grupal';

interface TierLike {
  isGroupTier?: boolean;
  groupKind?: GroupKind;
}

export const isGrupal = (t?: TierLike | null) => !!t?.isGroupTier && t.groupKind === 'grupal';

/** "Palco" / "Entrada grupal" */
export const groupTitle = (t?: TierLike | null) => (isGrupal(t) ? 'Entrada grupal' : 'Palco');

/** "palco(s)" / "grupo(s)" — para contar unidades. */
export const groupUnit = (t: TierLike | null | undefined, n = 1) =>
  isGrupal(t) ? (n === 1 ? 'grupo' : 'grupos') : n === 1 ? 'palco' : 'palcos';
