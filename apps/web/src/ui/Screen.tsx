import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { IconBack } from './icons.tsx';

export function Screen({ title, back, actions, children, wide = false }: { title: string; back?: string; actions?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <div className={`screen${wide ? ' wide' : ''}`}>
      <header>
        <div className={back ? 'titled' : undefined}>
          {back && <Link to={back} aria-label="Voltar" className="back"><IconBack /></Link>}
          <h1>{title}</h1>
        </div>
        {actions}
      </header>
      <main>{children}</main>
    </div>
  );
}
