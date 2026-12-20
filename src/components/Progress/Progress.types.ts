import { Size } from 'uilib/types';

export interface CommonProgressProps {
  value: number;
  showPercentage?: boolean;
  /** Still working: a wave runs left to right over the filled part. */
  loading?: boolean;
  size?: Size;
  className?: string;
}

export interface ProgressProps extends CommonProgressProps {
  alignText?: 'left' | 'center' | 'right';
}
