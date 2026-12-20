import { Transform } from 'class-transformer';

/** Pangkas spasi; nilai non-string dibiarkan agar ditolak validator. */
export const Trim = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export const TrimLower = () =>
  Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  );
