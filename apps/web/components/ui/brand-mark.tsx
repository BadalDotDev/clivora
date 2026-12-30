type BrandMarkProps = {
  size?: 'sm' | 'md';
  variant?: 'light' | 'dark';
};

export function BrandMark({ size = 'md', variant = 'light' }: BrandMarkProps) {
  const dimension = size === 'sm' ? 'h-7 w-7' : 'h-8 w-8';
  const src = variant === 'dark' ? '/brand/logo-mark-dark.png' : '/brand/logo-mark-light.png';

  return (
    <img src={src} alt="" aria-hidden="true" className={`${dimension} shrink-0 object-contain`} />
  );
}
