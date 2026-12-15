import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { QuestionMarkCircleIcon } from '@heroicons/react/24/outline';
import HelpModal from './HelpModal';

interface FloatingHelpButtonProps {
  onClick: () => void;
}

const FloatingHelpButton: React.FC<FloatingHelpButtonProps> = ({ onClick }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const handleClick = () => {
    setIsModalOpen(true);
  };

  return (
    <>
      <div className="fixed bottom-5 right-5 sm:bottom-8 sm:right-8 z-40 w-12 h-12 sm:w-14 sm:h-14">
        {/* Ripple effects */}
        <div className="absolute inset-0 animate-ripple-1">
          <div className="absolute inset-0 rounded-full bg-gradient-to-r from-brand-gold to-brand-300 opacity-25"></div>
        </div>
        <div className="absolute inset-0 animate-ripple-2">
          <div className="absolute inset-0 rounded-full bg-gradient-to-r from-brand-gold to-brand-300 opacity-25"></div>
        </div>
        <div className="absolute inset-0 animate-ripple-3">
          <div className="absolute inset-0 rounded-full bg-gradient-to-r from-brand-gold to-brand-300 opacity-25"></div>
        </div>
        
        {/* Main button */}
        <motion.button
          className="absolute inset-0 p-2.5 bg-brand-navy border border-brand-gold text-brand-300 rounded-full shadow-lg cursor-pointer overflow-hidden"
          whileHover={{ scale: 1.1 }}
          whileTap={{ scale: 0.95 }}
          animate={{
            boxShadow: [
              "0 0 0 0 rgba(212, 164, 77, 0.7)",
              "0 0 0 20px rgba(212, 164, 77, 0)",
            ],
          }}
          transition={{
            boxShadow: {
              repeat: Infinity,
              duration: 2,
            },
          }}
          onClick={handleClick}
          aria-label="Help"
        >
          <motion.div
            className="w-full h-full flex items-center justify-center"
            animate={{ 
              scale: [1, 1.2, 1],
              rotate: [0, 10, -10, 0]
            }}
            transition={{ 
              duration: 2,
              repeat: Infinity,
              ease: "easeInOut"
            }}
          >
            <QuestionMarkCircleIcon className="w-8 h-8" />
          </motion.div>
        </motion.button>
      </div>

      <HelpModal 
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
      />
    </>
  );
};

export default FloatingHelpButton;
