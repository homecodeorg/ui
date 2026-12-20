import cn from 'classnames';

import { ProgressProps } from './Progress.types';
import { calculateProgress } from './Progress.helpers';
import S from './Progress.styl';

export function Progress({
  value,
  showPercentage,
  loading = false,
  size = 'm',
  alignText = 'center',
  className,
}: ProgressProps) {
  const progress = calculateProgress(value);
  const classes = cn(
    S.root,
    S[`size-${size}`],
    S[`align-${alignText}`],
    value > 0 && S.animated,
    loading && S.loading,
    className
  );

  return (
    <div
      className={classes}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress)}
      aria-busy={loading || undefined}
    >
      <div className={S.bar} style={{ width: `${progress}%` }} />
      {showPercentage && <div className={S.label}>{Math.round(progress)}%</div>}
    </div>
  );
}
