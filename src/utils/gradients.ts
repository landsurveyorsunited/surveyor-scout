
// Maps US States to unique dark dashboard-style gradients
const stateThemes: Record<string, string> = {
    'AL': 'bg-gradient-to-br from-gray-900 via-gray-900 to-red-950 border-red-900/50',
    'AK': 'bg-gradient-to-br from-gray-900 via-gray-900 to-cyan-950 border-cyan-900/50',
    'AZ': 'bg-gradient-to-br from-gray-900 via-gray-900 to-orange-950 border-orange-900/50',
    'AR': 'bg-gradient-to-br from-gray-900 via-gray-900 to-rose-950 border-rose-900/50',
    'CA': 'bg-gradient-to-br from-gray-900 via-gray-900 to-amber-950 border-amber-900/50',
    'CO': 'bg-gradient-to-br from-gray-900 via-gray-900 to-blue-950 border-blue-900/50',
    'CT': 'bg-gradient-to-br from-gray-900 via-gray-900 to-indigo-950 border-indigo-900/50',
    'DE': 'bg-gradient-to-br from-gray-900 via-gray-900 to-sky-950 border-sky-900/50',
    'FL': 'bg-gradient-to-br from-gray-900 via-gray-900 to-orange-900 border-orange-800/50',
    'GA': 'bg-gradient-to-br from-gray-900 via-gray-900 to-red-900 border-red-800/50',
    'HI': 'bg-gradient-to-br from-gray-900 via-gray-900 to-yellow-950 border-yellow-900/50',
    'ID': 'bg-gradient-to-br from-gray-900 via-gray-900 to-stone-800 border-stone-700/50',
    'IL': 'bg-gradient-to-br from-gray-900 via-gray-900 to-violet-950 border-violet-900/50',
    'IN': 'bg-gradient-to-br from-gray-900 via-gray-900 to-amber-900 border-amber-800/50',
    'IA': 'bg-gradient-to-br from-gray-900 via-gray-900 to-yellow-900 border-yellow-800/50',
    'KS': 'bg-gradient-to-br from-gray-900 via-gray-900 to-blue-900 border-blue-800/50',
    'KY': 'bg-gradient-to-br from-gray-900 via-gray-900 to-blue-800 border-blue-700/50',
    'LA': 'bg-gradient-to-br from-gray-900 via-gray-900 to-purple-950 border-purple-900/50',
    'ME': 'bg-gradient-to-br from-gray-900 via-gray-900 to-pine-950 border-emerald-900/50',
    'MD': 'bg-gradient-to-br from-gray-900 via-gray-900 to-red-950 border-red-900/50',
    'MA': 'bg-gradient-to-br from-gray-900 via-gray-900 to-blue-950 border-blue-900/50',
    'MI': 'bg-gradient-to-br from-gray-900 via-gray-900 to-cyan-900 border-cyan-800/50',
    'MN': 'bg-gradient-to-br from-gray-900 via-gray-900 to-sky-900 border-sky-800/50',
    'MS': 'bg-gradient-to-br from-gray-900 via-gray-900 to-red-900 border-red-800/50',
    'MO': 'bg-gradient-to-br from-gray-900 via-gray-900 to-amber-900 border-amber-800/50',
    'MT': 'bg-gradient-to-br from-gray-900 via-gray-900 to-slate-800 border-slate-700/50',
    'NE': 'bg-gradient-to-br from-gray-900 via-gray-900 to-red-950 border-red-900/50',
    'NV': 'bg-gradient-to-br from-gray-900 via-gray-900 to-blue-900 border-blue-800/50',
    'NH': 'bg-gradient-to-br from-gray-900 via-gray-900 to-gray-800 border-gray-700/50',
    'NJ': 'bg-gradient-to-br from-gray-900 via-gray-900 to-yellow-900 border-yellow-800/50',
    'NM': 'bg-gradient-to-br from-gray-900 via-gray-900 to-yellow-800 border-yellow-700/50',
    'NY': 'bg-gradient-to-br from-gray-900 via-gray-900 to-blue-950 border-blue-900/50',
    'NC': 'bg-gradient-to-br from-gray-900 via-gray-900 to-red-900 border-red-800/50',
    'ND': 'bg-gradient-to-br from-gray-900 via-gray-900 to-green-950 border-green-900/50',
    'OH': 'bg-gradient-to-br from-gray-900 via-gray-900 to-red-950 border-red-900/50',
    'OK': 'bg-gradient-to-br from-gray-900 via-gray-900 to-sky-950 border-sky-900/50',
    'OR': 'bg-gradient-to-br from-gray-900 via-gray-900 to-blue-900 border-blue-800/50',
    'PA': 'bg-gradient-to-br from-gray-900 via-gray-900 to-yellow-800 border-yellow-700/50',
    'RI': 'bg-gradient-to-br from-gray-900 via-gray-900 to-blue-800 border-blue-700/50',
    'SC': 'bg-gradient-to-br from-gray-900 via-gray-900 to-indigo-900 border-indigo-800/50',
    'SD': 'bg-gradient-to-br from-gray-900 via-gray-900 to-cyan-900 border-cyan-800/50',
    'TN': 'bg-gradient-to-br from-gray-900 via-gray-900 to-orange-900 border-orange-800/50',
    'TX': 'bg-gradient-to-br from-gray-900 via-gray-900 to-red-950 border-red-900/50',
    'UT': 'bg-gradient-to-br from-gray-900 via-gray-900 to-orange-800 border-orange-700/50',
    'VT': 'bg-gradient-to-br from-gray-900 via-gray-900 to-green-900 border-green-800/50',
    'VA': 'bg-gradient-to-br from-gray-900 via-gray-900 to-blue-900 border-blue-800/50',
    'WA': 'bg-gradient-to-br from-gray-900 via-gray-900 to-emerald-950 border-emerald-900/50',
    'WV': 'bg-gradient-to-br from-gray-900 via-gray-900 to-blue-900 border-blue-800/50',
    'WI': 'bg-gradient-to-br from-gray-900 via-gray-900 to-red-800 border-red-700/50',
    'WY': 'bg-gradient-to-br from-gray-900 via-gray-900 to-yellow-900 border-yellow-800/50',
    'DC': 'bg-gradient-to-br from-gray-900 via-gray-900 to-pink-900 border-pink-800/50'
};

const defaultTheme = 'bg-gradient-to-br from-gray-900 to-gray-800 border-gray-700';

const stateAbbr: Record<string, string> = {
    'Alabama': 'AL', 'Alaska': 'AK', 'Arizona': 'AZ', 'Arkansas': 'AR', 'California': 'CA',
    'Colorado': 'CO', 'Connecticut': 'CT', 'Delaware': 'DE', 'Florida': 'FL', 'Georgia': 'GA',
    'Hawaii': 'HI', 'Idaho': 'ID', 'Illinois': 'IL', 'Indiana': 'IN', 'Iowa': 'IA',
    'Kansas': 'KS', 'Kentucky': 'KY', 'Louisiana': 'LA', 'Maine': 'ME', 'Maryland': 'MD',
    'Massachusetts': 'MA', 'Michigan': 'MI', 'Minnesota': 'MN', 'Mississippi': 'MS', 'Missouri': 'MO',
    'Montana': 'MT', 'Nebraska': 'NE', 'Nevada': 'NV', 'New Hampshire': 'NH', 'New Jersey': 'NJ',
    'New Mexico': 'NM', 'New York': 'NY', 'North Carolina': 'NC', 'North Dakota': 'ND', 'Ohio': 'OH',
    'Oklahoma': 'OK', 'Oregon': 'OR', 'Pennsylvania': 'PA', 'Rhode Island': 'RI', 'South Carolina': 'SC',
    'South Dakota': 'SD', 'Tennessee': 'TN', 'Texas': 'TX', 'Utah': 'UT', 'Vermont': 'VT',
    'Virginia': 'VA', 'Washington': 'WA', 'West Virginia': 'WV', 'Wisconsin': 'WI', 'Wyoming': 'WY',
    'District of Columbia': 'DC'
};

export const getCardStyle = (location: string = ''): string => {
    // Try to find state in the string
    let foundAbbr = '';
    
    // Check for "City, ST" format
    const parts = location.split(',');
    if (parts.length > 1) {
        const potentialSt = parts[1].trim().toUpperCase();
        if (stateThemes[potentialSt]) {
            foundAbbr = potentialSt;
        }
    }

    // Check for full state name if abbr not found
    if (!foundAbbr) {
        for (const [name, abbr] of Object.entries(stateAbbr)) {
            if (location.includes(name)) {
                foundAbbr = abbr;
                break;
            }
        }
    }

    const theme = stateThemes[foundAbbr] || defaultTheme;
    return `${theme} border shadow-lg backdrop-blur-sm`;
};
