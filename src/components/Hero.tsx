import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import AuthModal from './AuthModal';
import defaultHero from '../assets/architecture.jpg';

const fadeIn = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
};

const slides = [
  {
    id: 1,
    image: defaultHero,
    alt: 'Glass office towers viewed from below',
    content: {
      title: 'Consumer',
      highlight: 'Portal',
      subtitle: 'View statements, submit meter readings and manage your municipal account in one place.',
      showDefaultButtons: true
    }
  },
  {
    id: 2,
    image: 'https://images.unsplash.com/photo-1524813686514-a57563d77965?q=80&w=1632&auto=format&fit=crop',
    alt: 'Community Service',
    content: {
      title: 'Exciting News!',
      subtitle: 'Your municipal statements are now available at your fingertips—anytime, anywhere, 24/7! Say goodbye to waiting for office hours and hello to ultimate convenience.',
      showStatementButton: true
    }
  },
  {
    id: 3,
    image: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?q=80&w=1470&auto=format&fit=crop',
    alt: 'Modern Infrastructure',
    content: {
      title: 'Did you know?',
      subtitle: 'You can play a key role in ensuring accurate billing by uploading your meter readings. Take control and make sure you\'re charged correctly for what you use!',
      showMeterButton: true
    }
  },
  {
    id: 4,
    image: 'https://images.unsplash.com/photo-1556742502-ec7c0e9f34b1?q=80&w=1374&auto=format&fit=crop&ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
    alt: 'Water Service',
    content: {
      title: 'Did you know?',
      subtitle: 'You can easily set up payment arrangements online through our Consumer Portal, allowing you to tailor a payment plan that suits your budget and needs!',
      showPaymentButton: true
    }
  },
  {
    id: 5,
    image: 'https://images.unsplash.com/photo-1497366811353-6870744d04b2?q=80&w=1469&auto=format&fit=crop',
    alt: 'Community Development',
    content: {
      title: 'Did you know?',
      subtitle: 'The Consumer Portal allows you to submit queries directly to a dedicated municipal agent, ensuring quick responses and efficient resolution of your concerns',
      showQueryButton: true
    }
  }
];

interface HeroProps {
  onLoginSuccess?: (email: string) => void;
  onNewUserSignup?: (email: string, name: string) => void;
}

export default function Hero({ onLoginSuccess, onNewUserSignup }: HeroProps) {
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [imageLoadErrors, setImageLoadErrors] = useState<Record<number, boolean>>({});
  const [isAutoplayPaused, setIsAutoplayPaused] = useState(false);

  const nextSlide = useCallback(() => {
    if (!isAutoplayPaused) {
      setCurrentSlide((prev) => (prev + 1) % slides.length);
    }
  }, [isAutoplayPaused]);

  useEffect(() => {
    const timer = setInterval(nextSlide, 10000);
    return () => clearInterval(timer);
  }, [nextSlide]);

  const handleImageError = (slideId: number) => {
    console.warn(`Failed to load image for slide ${slideId}, using fallback`);
    setImageLoadErrors(prev => ({
      ...prev,
      [slideId]: true
    }));
  };

  const handleSlideChange = (index: number) => {
    setCurrentSlide(index);
    setIsAutoplayPaused(true);
    setTimeout(() => setIsAutoplayPaused(false), 10000);
  };

  return (
    <section id="hero" className="relative flex items-center min-h-[100svh] pt-20 bg-brand-navy overflow-hidden">
      {/* Slider Background */}
      <div className="absolute inset-x-0 top-20 bottom-0">
        {slides.map((slide, index) => (
          <motion.div
            key={slide.id}
            initial={{ opacity: 0 }}
            animate={{ 
              opacity: currentSlide === index ? 1 : 0,
              scale: currentSlide === index ? 1 : 1.1
            }}
            transition={{ duration: 0.8 }}
            className="absolute inset-0"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-[#101828]/95 via-[#101828]/70 to-[#101828]/60 md:to-[#101828]/20 z-10" />
            <img
              src={imageLoadErrors[slide.id] ? defaultHero : slide.image}
              alt={slide.alt}
              className="w-full h-full object-cover transform transition-transform duration-10000 scale-100"
              style={{ 
                transform: currentSlide === index ? 'scale(1.1)' : 'scale(1)',
                transition: 'transform 10s linear'
              }}
              onError={slide.image === defaultHero ? undefined : () => handleImageError(slide.id)}
            />
          </motion.div>
        ))}
      </div>

      {/* Content */}
      <div className="relative z-20 w-full w-full mx-auto px-6 lg:px-10 2xl:px-16 pt-12 pb-24">
        <div className="max-w-xl">
          <div className="flex items-center gap-4 text-brand-300 font-semibold text-sm tracking-[0.2em] uppercase mb-5">
            <span className="w-12 h-0.5 bg-brand-gold" /> STCT Group
          </div>
          {slides.map((slide, index) => (
            <div
              key={slide.id}
              className={`transition-all duration-1000 ${
                currentSlide === index ? 'opacity-100 transform translate-y-0' : 'opacity-0 transform translate-y-4 hidden'
              }`}
            >
              <motion.div
                initial="initial"
                animate="animate"
                variants={fadeIn}
              >
                <h1 className="text-[clamp(2.75rem,12vw,4.5rem)] sm:text-7xl lg:text-8xl font-bold tracking-tight text-white mb-6 leading-none">
                  {slide.content.title}
                  {slide.content.highlight && (
                    <span className="text-brand-300 block">
                      {slide.content.highlight}
                    </span>
                  )}
                </h1>
              </motion.div>

              <motion.p
                className="text-lg sm:text-xl leading-relaxed sm:leading-relaxed text-gray-100 mb-8 max-w-lg"
                initial="initial"
                animate="animate"
                variants={fadeIn}
                transition={{ delay: 0.2 }}
              >
                {slide.content.subtitle}
              </motion.p>

              <motion.div
                className="flex flex-wrap items-center gap-3 sm:gap-5 text-sm sm:text-base"
                initial="initial"
                animate="animate"
                variants={fadeIn}
                transition={{ delay: 0.4 }}
              >
                {slide.content.showDefaultButtons && (
                  <>
                    <button
                      onClick={() => setIsAuthModalOpen(true)}
                      className="px-4 sm:px-7 py-3 bg-brand-300 text-brand-navy rounded-full font-semibold hover:bg-brand-200 transition-all hover:scale-105 flex items-center gap-2 shadow-lg"
                    >
                      Get Started <ArrowRight className="w-5 h-5" />
                    </button>
                    <button 
                      className="px-4 sm:px-7 py-3 border border-white/60 text-white rounded-full font-semibold hover:bg-white/10 transition-all hover:scale-105 shadow-lg"
                      onClick={() => {
                        const featuresSection = document.getElementById('features');
                        if (featuresSection) {
                          featuresSection.scrollIntoView({ behavior: 'smooth' });
                        }
                      }}
                    >
                      Learn More
                    </button>
                  </>
                )}
                {slide.content.showStatementButton && (
                  <button
                    onClick={() => setIsAuthModalOpen(true)}
                    className="px-4 sm:px-7 py-3 bg-brand-300 text-brand-navy rounded-full font-semibold hover:bg-brand-200 transition-all hover:scale-105 flex items-center gap-2 group shadow-lg"
                  >
                    View Your Statement
                    <ArrowRight className="w-5 h-5 transform group-hover:translate-x-1 transition-transform" />
                  </button>
                )}
                {slide.content.showMeterButton && (
                  <button
                    onClick={() => setIsAuthModalOpen(true)}
                    className="px-4 sm:px-7 py-3 bg-brand-300 text-brand-navy rounded-full font-semibold hover:bg-brand-200 transition-all hover:scale-105 flex items-center gap-2 group shadow-lg"
                  >
                    Submit Meter Readings
                    <ArrowRight className="w-5 h-5 transform group-hover:translate-x-1 transition-transform" />
                  </button>
                )}
                {slide.content.showPaymentButton && (
                  <button
                    onClick={() => setIsAuthModalOpen(true)}
                    className="px-4 sm:px-7 py-3 bg-brand-300 text-brand-navy rounded-full font-semibold hover:bg-brand-200 transition-all hover:scale-105 flex items-center gap-2 group shadow-lg"
                  >
                    Make Payment Arrangement
                    <ArrowRight className="w-5 h-5 transform group-hover:translate-x-1 transition-transform" />
                  </button>
                )}
                {slide.content.showQueryButton && (
                  <button
                    onClick={() => setIsAuthModalOpen(true)}
                    className="px-4 sm:px-7 py-3 bg-brand-300 text-brand-navy rounded-full font-semibold hover:bg-brand-200 transition-all hover:scale-105 flex items-center gap-2 group shadow-lg"
                  >
                    Submit Queries
                    <ArrowRight className="w-5 h-5 transform group-hover:translate-x-1 transition-transform" />
                  </button>
                )}
              </motion.div>
            </div>
          ))}
        </div>
      </div>

      {/* Pagination Dots */}
      <div className="absolute bottom-8 left-1/2 transform -translate-x-1/2 flex gap-2 z-20">
        {slides.map((_, index) => (
          <button
            key={index}
            onClick={() => handleSlideChange(index)}
            className={`w-3 h-3 rounded-full transition-all ${
              currentSlide === index
                ? 'bg-brand-300 w-6'
                : 'bg-white/50 hover:bg-white/80'
            }`}
            aria-label={`Go to slide ${index + 1}`}
          />
        ))}
      </div>

      <AuthModal 
        isOpen={isAuthModalOpen} 
        onClose={() => setIsAuthModalOpen(false)} 
        onLoginSuccess={onLoginSuccess || (() => {})}
        onNewUserSignup={onNewUserSignup || (() => {})}
      />
    </section>
  );
}
