
import React from 'react';
import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Map, Shield, FileText } from 'lucide-react';

interface LegalPageProps {
  onBack: () => void;
}

/**
 * Privacy Policy Page.
 */
export const PrivacyPolicy: React.FC<LegalPageProps> = ({ onBack }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="w-full h-full overflow-y-auto"
    >
      <div className="max-w-4xl mx-auto px-6 pt-12 pb-32 text-white/80">
        <button
          onClick={onBack}
          className="flex items-center gap-2 text-white/40 hover:text-white mb-8 transition-colors"
        >
          <ArrowLeft size={16} />
          <span>Back to App</span>
        </button>

        <div className="flex items-center gap-4 mb-8">
          <Shield size={32} className="text-blue-400" />
          <h1 className="text-4xl font-bold text-white uppercase tracking-tighter">Privacy Policy</h1>
        </div>

        <div className="space-y-8 text-sm leading-relaxed">
          <section>
            <h2 className="text-xl font-semibold text-white mb-4 uppercase tracking-widest">1. Information We Collect</h2>
            <p className="mb-4">
              Surveyor Scout collects information you provide directly to us, such as when you create an account,
              use our services, or communicate with us. This may include your name, email address, phone number,
              and any other information you choose to provide.
            </p>
            <p>
              We also collect information automatically when you use our services, including log information,
              device information, and information collected by cookies and other tracking technologies.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-4 uppercase tracking-widest">2. How We Use Information</h2>
            <p className="mb-4">
              We use the information we collect to provide, maintain, and improve our services, to develop new ones,
              and to protect Surveyor Scout and our users.
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li>To personalize your experience and provide tailored content.</li>
              <li>To communicate with you about products, services, offers, and events.</li>
              <li>To monitor and analyze trends, usage, and activities in connection with our services.</li>
              <li>To detect, investigate, and prevent fraudulent transactions and other illegal activities.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-4 uppercase tracking-widest">3. Sharing of Information</h2>
            <p className="mb-4">
              We do not share your personal information with companies, organizations, or individuals outside of
              Surveyor Scout except in the following cases:
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li>With your consent or at your direction.</li>
              <li>With vendors, consultants, and other service providers who need access to such information to carry out work on our behalf.</li>
              <li>In response to a request for information if we believe disclosure is in accordance with any applicable law, regulation, or legal process.</li>
              <li>Between and among Surveyor Scout and our current and future parents, affiliates, subsidiaries, and other companies under common control and ownership.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-4 uppercase tracking-widest">4. Cookies and Tracking</h2>
            <p>
              Most web browsers are set to accept cookies by default. If you prefer, you can usually choose to set
              your browser to remove or reject browser cookies. Please note that if you choose to remove or reject
              cookies, this could affect the availability and functionality of our services.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-4 uppercase tracking-widest">5. Your Choices</h2>
            <p>
              You may update, correct, or delete information about you at any time by logging into your online
              account or emailing us. If you wish to delete or deactivate your account, please email us, but note
              that we may retain certain information as required by law or for legitimate business purposes.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-4 uppercase tracking-widest">6. Security</h2>
            <p>
              We work hard to protect Surveyor Scout and our users from unauthorized access to or unauthorized
              alteration, disclosure, or destruction of information we hold. We use a variety of security measures,
              including encryption and authentication tools, to help protect your information.
            </p>
          </section>
        </div>
      </div>
    </motion.div>
  );
};

/**
 * Terms of Service Page.
 */
export const TermsOfService: React.FC<LegalPageProps> = ({ onBack }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="w-full h-full overflow-y-auto"
    >
      <div className="max-w-4xl mx-auto px-6 pt-12 pb-32 text-white/80">
        <button
          onClick={onBack}
          className="flex items-center gap-2 text-white/40 hover:text-white mb-8 transition-colors"
        >
          <ArrowLeft size={16} />
          <span>Back to App</span>
        </button>

        <div className="flex items-center gap-4 mb-8">
          <FileText size={32} className="text-green-400" />
          <h1 className="text-4xl font-bold text-white uppercase tracking-tighter">Terms of Service</h1>
        </div>

        <div className="space-y-8 text-sm leading-relaxed">
          <section>
            <h2 className="text-xl font-semibold text-white mb-4 uppercase tracking-widest">1. Acceptance of Terms</h2>
            <p>
              By accessing or using Surveyor Scout, you agree to be bound by these Terms of Service. If you do not
              agree to all the terms and conditions, then you may not access the service. These Terms apply to all
              visitors, users, and others who access or use the service.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-4 uppercase tracking-widest">2. User Accounts</h2>
            <p className="mb-4">
              When you create an account with us, you must provide information that is accurate, complete, and
              current at all times. Failure to do so constitutes a breach of the Terms, which may result in
              immediate termination of your account on our service.
            </p>
            <p>
              You are responsible for safeguarding the password that you use to access the service and for any
              activities or actions under your password, whether your password is with our service or a
              third-party service.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-4 uppercase tracking-widest">3. Use of Service</h2>
            <p className="mb-4">
              You may use the service only for lawful purposes and in accordance with these Terms. You agree not
              to use the service:
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li>In any way that violates any applicable federal, state, local, or international law or regulation.</li>
              <li>For the purpose of exploiting, harming, or attempting to exploit or harm minors in any way.</li>
              <li>To transmit, or procure the sending of, any advertising or promotional material, including any "junk mail", "chain letter", "spam", or any other similar solicitation.</li>
              <li>To impersonate or attempt to impersonate Surveyor Scout, a Surveyor Scout employee, another user, or any other person or entity.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-4 uppercase tracking-widest">4. Intellectual Property</h2>
            <p>
              The service and its original content, features, and functionality are and will remain the exclusive
              property of Surveyor Scout and its licensors. The service is protected by copyright, trademark, and
              other laws of both the United States and foreign countries. Our trademarks and trade dress may not
              be used in connection with any product or service without the prior written consent of Surveyor Scout.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-4 uppercase tracking-widest">5. Termination</h2>
            <p>
              We may terminate or suspend your account immediately, without prior notice or liability, for any
              reason whatsoever, including without limitation if you breach the Terms. Upon termination, your
              right to use the service will immediately cease.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-4 uppercase tracking-widest">6. Limitation of Liability</h2>
            <p>
              In no event shall Surveyor Scout, nor its directors, employees, partners, agents, suppliers, or
              affiliates, be liable for any indirect, incidental, special, consequential, or punitive damages,
              including without limitation, loss of profits, data, use, goodwill, or other intangible losses,
              resulting from your access to or use of or inability to access or use the service.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-4 uppercase tracking-widest">7. Governing Law</h2>
            <p>
              These Terms shall be governed and construed in accordance with the laws of the United States,
              without regard to its conflict of law provisions. Our failure to enforce any right or provision of
              these Terms will not be considered a waiver of those rights.
            </p>
          </section>
        </div>
      </div>
    </motion.div>
  );
};

/**
 * Sitemap Page.
 */
export const Sitemap: React.FC<LegalPageProps> = ({ onBack }) => {
  const links = [
    { name: 'Directory', mode: 'directory', path: '/directory' },
    { name: 'Jobs', mode: 'jobs', path: '/jobs' },
    { name: 'Events', mode: 'events', path: '/events' },
    { name: 'Saved firms', mode: 'favorites', path: '/my-favorites' },
    { name: 'Mentorship', mode: 'mentorship', path: '/mentorship' },
    { name: 'Marketplace', mode: 'marketplace', path: '/marketplace' },
    { name: 'State Shortlist', mode: 'shortlist', path: '/shortlist' },
    { name: 'Privacy Policy', mode: 'privacy-policy', path: '/privacy' },
    { name: 'Terms of Service', mode: 'terms-of-service', path: '/terms' },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="w-full h-full overflow-y-auto"
    >
      <div className="max-w-4xl mx-auto px-6 pt-12 pb-32 text-white/80">
        <button
          onClick={onBack}
          className="flex items-center gap-2 text-white/40 hover:text-white mb-8 transition-colors"
        >
          <ArrowLeft size={16} />
          <span>Back to App</span>
        </button>

        <div className="flex items-center gap-4 mb-8">
          <Map size={32} className="text-yellow-400" />
          <h1 className="text-4xl font-bold text-white uppercase tracking-tighter">Sitemap</h1>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="bg-white/5 border border-white/10 rounded-2xl p-8">
            <h2 className="text-xl font-semibold text-white mb-6 uppercase tracking-widest">Main Navigation</h2>
            <ul className="space-y-4">
              {links.map((link) => (
                <li key={link.mode}>
                  <Link
                    to={link.path}
                    className="text-sm hover:text-white transition-colors flex items-center gap-2"
                  >
                    <span className="w-1.5 h-1.5 bg-yellow-400 rounded-full" />
                    {link.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-2xl p-8">
            <h2 className="text-xl font-semibold text-white mb-6 uppercase tracking-widest">External Resources</h2>
            <ul className="space-y-4">
              <li>
                <a href="https://landsurveyorsunited.com" target="_blank" rel="noopener noreferrer" className="text-sm hover:text-white transition-colors flex items-center gap-2">
                  <span className="w-1.5 h-1.5 bg-blue-400 rounded-full" />
                  Land Surveyors United
                </a>
              </li>
              <li>
                <a href="https://surveyorscout.com" target="_blank" rel="noopener noreferrer" className="text-sm hover:text-white transition-colors flex items-center gap-2">
                  <span className="w-1.5 h-1.5 bg-blue-400 rounded-full" />
                  Surveyor Scout Official
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </motion.div>
  );
};
