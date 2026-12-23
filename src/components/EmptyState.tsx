import React from 'react';

interface EmptyStateProps {
  title: string;
  description: string;
  actionButton?: React.ReactNode;
  /** Kept so older screens still work. The closed door is always shown instead. */
  icon?: React.ReactNode;
}

const EmptyState: React.FC<EmptyStateProps> = ({ title, description, actionButton }) => (
  <div className="a-card a-none">
    <div className="a-shut" aria-hidden="true" />
    <h2>{title}</h2>
    <p>{description}</p>
    {actionButton && <div className="a-none-act">{actionButton}</div>}
  </div>
);

export default EmptyState;
