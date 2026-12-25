import React from 'react';

const Card = ({ 
  children, 
  className = '',
  onClick,
  hoverable = false,
  ...props 
}) => {
  const baseStyles = 'bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900 transition-colors';
  const hoverStyles = hoverable ? 'hover:shadow-md dark:hover:shadow-gray-700 transition-shadow cursor-pointer' : '';

  return (
    <div
      onClick={onClick}
      className={`${baseStyles} ${hoverStyles} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};

export const CardHeader = ({ children, className = '' }) => (
  <div className={`px-6 py-4 border-b border-gray-200 dark:border-gray-700 transition-colors ${className}`}>
    {children}
  </div>
);

// A megadott className felváltja az alap belső margót (a Tailwind-osztályok sorrendje miatt nem írná felül)
export const CardBody = ({ children, className = 'px-6 py-4' }) => (
  <div className={className}>
    {children}
  </div>
);

export const CardFooter = ({ children, className = '' }) => (
  <div className={`px-6 py-4 border-t border-gray-200 dark:border-gray-700 transition-colors ${className}`}>
    {children}
  </div>
);

export default Card;