import React, { useState } from 'react';
import { BookOpen, LogOut, Menu, X, Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { VIEWS } from '../../utils/constants';
import Avatar from '../common/Avatar';
import Button from '../common/Button';
import DarkModeToggle from '../common/DarkModeToggle';

const NAV_ITEMS = [
  { id: VIEWS.DASHBOARD, label: 'Kezdőlap' },
  { id: VIEWS.ALL_QUIZZES, label: 'Tesztek' },
  { id: VIEWS.ALL_RESULTS, label: 'Eredmények' },
  { id: VIEWS.UPLOAD, label: 'Importálás' }
];

const Header = ({ currentView, onViewChange }) => {
  const { user, logout } = useAuth();
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const name = user.name || user.email || '?';

  const go = (viewId) => {
    onViewChange(viewId);
    setMobileMenuOpen(false);
  };

  const navButton = (item, className) => (
    <button
      key={item.id}
      onClick={() => go(item.id)}
      aria-current={currentView === item.id ? 'page' : undefined}
      className={`${className} rounded-lg transition font-medium ${currentView === item.id
        ? 'bg-indigo-100 dark:bg-indigo-900 text-indigo-700 dark:text-indigo-300'
        : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'}`}
    >
      {item.label}
    </button>
  );

  return (
    <nav className="bg-white dark:bg-gray-800 shadow-sm border-b dark:border-gray-700 sticky top-0 z-40 transition-colors">
      <div className="max-w-7xl mx-auto px-4 py-3">
        <div className="flex justify-between items-center gap-4">
          <button onClick={() => go(VIEWS.DASHBOARD)} className="flex items-center gap-2 hover:opacity-80 transition">
            <BookOpen className="w-8 h-8 text-indigo-600 dark:text-indigo-400" />
            <span className="text-xl font-bold text-gray-800 dark:text-white">Exami</span>
          </button>

          <div className="hidden lg:flex flex-1 gap-1 items-center ml-4">
            {NAV_ITEMS.map(item => navButton(item, 'px-4 py-2'))}
          </div>

          <div className="flex items-center gap-2">
            <Button onClick={() => go(VIEWS.CREATE)} size="sm" className="gap-1 whitespace-nowrap">
              <Plus className="w-4 h-4" />
              Új teszt
            </Button>
            <DarkModeToggle />

            <div className="relative hidden lg:block">
              <button
                onClick={() => setShowUserMenu(!showUserMenu)}
                aria-expanded={showUserMenu}
                className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition"
              >
                <Avatar name={name} size="sm" />
                <span className="text-sm text-gray-700 dark:text-gray-300 font-medium">{name}</span>
              </button>
              {showUserMenu && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setShowUserMenu(false)} />
                  <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-gray-800 rounded-lg shadow-lg dark:shadow-gray-900 border border-gray-200 dark:border-gray-700 py-1 z-40">
                    <button
                      onClick={logout}
                      className="w-full px-4 py-2 text-left text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center gap-2 transition"
                    >
                      <LogOut className="w-4 h-4" />
                      Kilépés
                    </button>
                  </div>
                </>
              )}
            </div>

            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition"
              aria-label={mobileMenuOpen ? 'Menü bezárása' : 'Menü megnyitása'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden mt-3 pt-3 border-t dark:border-gray-700 flex flex-col gap-1">
            {NAV_ITEMS.map(item => navButton(item, 'px-4 py-3 text-left'))}
            <div className="mt-2 pt-3 border-t dark:border-gray-700 flex items-center justify-between gap-3 px-2">
              <span className="flex items-center gap-3 min-w-0">
                <Avatar name={name} size="sm" />
                <span className="text-sm font-medium text-gray-700 dark:text-gray-300 truncate">{name}</span>
              </span>
              <Button onClick={logout} variant="ghost" size="sm" className="gap-2">
                <LogOut className="w-4 h-4" />
                Kilépés
              </Button>
            </div>
          </div>
        )}
      </div>
    </nav>
  );
};

export default Header;
