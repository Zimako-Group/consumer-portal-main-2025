import logo from '../assets/stct-group.png';

export default function BrandLogo({ className = 'h-16' }: { className?: string }) {
  return (
    <img
      src={logo}
      alt="STCT Group"
      width={159}
      height={266}
      className={`w-auto object-contain bg-white rounded-sm shrink-0 ${className}`}
    />
  );
}
