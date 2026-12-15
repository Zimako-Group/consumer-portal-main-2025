import BrandLogo from './BrandLogo';
import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LogIn, Menu, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import AuthModal from './AuthModal';

interface NavbarProps {
  onLoginSuccess: (email: string) => void;
  onNewUserSignup: (email: string, name: string) => void;
}

export default function Navbar({ onLoginSuccess, onNewUserSignup }: NavbarProps) {
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleSmoothScroll = (e: React.MouseEvent<HTMLAnchorElement>, targetId: string) => {
    const element = document.getElementById(targetId);
    if (element) {
      e.preventDefault();
      const offset = 80; // Height of the fixed navbar
      const elementPosition = element.getBoundingClientRect().top;
      const offsetPosition = elementPosition + window.pageYOffset - offset;

      window.scrollTo({
        top: offsetPosition,
        behavior: 'smooth'
      });

      // Close mobile menu if open
      setIsMobileMenuOpen(false);
    }
  };

  const isHome = location.pathname === '/';
  const navLinks = [
    { href: '#features', label: 'Features' },
    { href: '#about', label: 'About' },
    { href: '#contact', label: 'Contact' },
    { href: '#faq', label: 'FAQ' }
  ].map(({ href, label }) => ({
    label,
    href: isHome ? href : href === '#features' ? '/#features' : href.replace('#', '/'),
    onClick: isHome
      ? (event: React.MouseEvent<HTMLAnchorElement>) => handleSmoothScroll(event, href.slice(1))
      : undefined,
  }));

  const brand = (
    <span className="flex items-center gap-3 sm:gap-4">
      <BrandLogo className="h-[68px]" />
      <span className="border-l border-brand-gold pl-3 sm:pl-4 text-[10px] sm:text-xs leading-relaxed tracking-[0.09em] uppercase font-bold text-brand-navy">
        Smart Metering &amp;<br />Revenue Enhancement
      </span>
    </span>
  );

  return (
    <>
      <motion.nav
        initial={{ y: -100 }}
        animate={{ y: 0 }}
        className={`fixed w-full z-50 bg-white transition-shadow duration-300 ${isScrolled ? 'shadow-lg' : ''}`}
      >
        <div className="w-full mx-auto px-4 sm:px-6 lg:px-10 2xl:px-16">
          <div className="flex justify-between items-center h-20">
            <Link
              to="/"
              aria-label="STCT Group home"
              onClick={isHome ? (e) => handleSmoothScroll(e, 'hero') : undefined}
            >
              {brand}
            </Link>

            {/* Desktop Menu */}
            <div className="hidden md:flex items-center space-x-5 lg:space-x-8">
              {navLinks.map((link, index) => (
                <motion.a
                  key={link.href}
                  href={link.href}
                  onClick={link.onClick}
                  initial={{ opacity: 0, y: -20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 * (index + 1) }}
                  className="font-medium transition-colors text-brand-navy hover:text-[#936619]"
                >
                  {link.label}
                </motion.a>
              ))}
              <motion.button
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 }}
                onClick={() => setIsAuthModalOpen(true)}
                className="bg-brand-navy text-white px-6 py-2.5 rounded-full font-medium flex items-center space-x-2 hover:bg-brand-500 transition-all hover:scale-105 focus:outline-none focus:ring-2 focus:ring-brand-gold focus:ring-offset-2"
              >
                <LogIn size={18} />
                <span>Login</span>
              </motion.button>
            </div>

            {/* Mobile Menu Button */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="md:hidden"
            >
              <button
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                aria-label={isMobileMenuOpen ? 'Close navigation' : 'Open navigation'}
                aria-expanded={isMobileMenuOpen}
                className="p-2 rounded-lg text-brand-navy hover:bg-gray-100"
              >
                {isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
              </button>
            </motion.div>
          </div>

          {/* Mobile Menu */}
          <AnimatePresence>
            {isMobileMenuOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="md:hidden overflow-hidden bg-white rounded-b-2xl shadow-lg"
              >
                <div className="px-4 py-3 space-y-1">
                  {navLinks.map((link) => (
                    <a
                      key={link.href}
                      href={link.href}
                      onClick={link.onClick}
                      className="block px-4 py-3 rounded-lg text-gray-700 font-medium hover:bg-brand-50 hover:text-brand-navy transition-colors"
                    >
                      {link.label}
                    </a>
                  ))}
                  <button
                    onClick={() => {
                      setIsAuthModalOpen(true);
                      setIsMobileMenuOpen(false);
                    }}
                    className="w-full mt-2 px-4 py-3 bg-brand-navy text-white rounded-lg font-medium hover:bg-brand-500 transition-colors flex items-center justify-center space-x-2"
                  >
                    <LogIn size={18} />
                    <span>Login</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.nav>

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onLoginSuccess={onLoginSuccess}
        onNewUserSignup={onNewUserSignup}
      />
    </>
  );
}