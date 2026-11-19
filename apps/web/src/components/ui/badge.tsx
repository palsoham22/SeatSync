import React from 'react';

type BadgeVariant =
  | 'default'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'purple'
  | 'slate';

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  className?: string;
}

const variantStyles: Record<BadgeVariant, string> = {
  default: 'bg-slate-800 text-slate-300 border-slate-700',
  success: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  warning: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  danger: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
  info: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
  purple: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20',
  slate: 'bg-slate-900 text-slate-400 border-slate-800',
};

export function Badge({ children, variant = 'default', className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${variantStyles[variant]} ${className}`}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case 'CONFIRMED':
    case 'ACTIVE':
    case 'NOW_SHOWING':
    case 'SUCCESS':
      return <Badge variant="success">{status}</Badge>;
    case 'PENDING':
    case 'SCHEDULED':
      return <Badge variant="warning">{status}</Badge>;
    case 'CANCELLED':
    case 'PAYMENT_FAILED':
    case 'FAILED':
      return <Badge variant="danger">{status}</Badge>;
    case 'HELD':
      return <Badge variant="warning">TEMPORARILY HELD</Badge>;
    case 'EXPIRED':
    case 'ENDED':
      return <Badge variant="slate">{status}</Badge>;
    case 'UPCOMING':
      return <Badge variant="info">{status}</Badge>;
    default:
      return <Badge variant="default">{status}</Badge>;
  }
}

export function SeatTypeBadge({ type }: { type: 'REGULAR' | 'PREMIUM' | 'RECLINER' | string }) {
  switch (type) {
    case 'RECLINER':
      return <Badge variant="purple">Recliner</Badge>;
    case 'PREMIUM':
      return <Badge variant="info">Premium</Badge>;
    case 'REGULAR':
    default:
      return <Badge variant="default">Regular</Badge>;
  }
}
