import { ValidateBy, ValidationOptions } from 'class-validator';

/** bcrypt hanya membaca 72 byte pertama, jadi lebih dari itu ditolak. */
export const BCRYPT_MAX_BYTES = 72;

export function MaxPasswordBytes(options?: ValidationOptions) {
  return ValidateBy(
    {
      name: 'maxPasswordBytes',
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' &&
          Buffer.byteLength(value, 'utf8') <= BCRYPT_MAX_BYTES,
        defaultMessage: () =>
          `password maksimal ${BCRYPT_MAX_BYTES} byte (hindari password terlalu panjang)`,
      },
    },
    options,
  );
}
