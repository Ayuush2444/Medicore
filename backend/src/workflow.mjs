export const transitions = {
  requested: ['confirmed', 'cancelled'],
  confirmed: ['checked_in', 'cancelled', 'no_show'],
  checked_in: ['in_progress'],
  in_progress: ['completed'],
  completed: [],
  cancelled: [],
  no_show: [],
};

export function canTransition(role, current, target) {
  if (!transitions[current]?.includes(target)) return false;
  if (role === 'patient') return target === 'cancelled';
  if (role === 'doctor') return ['in_progress', 'completed'].includes(target);
  if (role === 'receptionist') return ['confirmed', 'cancelled', 'checked_in', 'no_show'].includes(target);
  return role === 'admin';
}

