import React, { useEffect, useRef } from 'react';
// Admin → GitHub. The panel itself is Survey Academy's plain-DOM admin_github.js, mounted as-is.
import { mountGithub } from './github/admin_github.js';

const CSS_ID = 'gh-panel-css';

export const GithubPanel: React.FC = () => {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!document.getElementById(CSS_ID)) {
            const link = document.createElement('link');
            link.id = CSS_ID;
            link.rel = 'stylesheet';
            link.href = new URL('./github/github.css', import.meta.url).href;
            document.head.appendChild(link);
        }
        if (ref.current) mountGithub(ref.current);
    }, []);
    return <div ref={ref} className="gh-panel bg-black/40 backdrop-blur-md border border-gray-800 rounded-xl p-4 md:p-6" />;
};
