// One sample person per template, all in the shared resume shape.

export const SAMPLES = {
  modern: {
    name: 'Daniel Brooks', credentials: 'PLS', title: 'Professional Land Surveyor',
    location: 'Sacramento, CA', email: 'daniel.brooks@email.com', phone: '(916) 555-0142',
    links: ['linkedin.com/in/danielbrooks-pls'],
    summary: 'Licensed land surveyor with 11 years of boundary, ALTA/NSPS and topographic work across Northern California. Runs two field crews and signs 120+ maps a year, with almost no returns from county surveyors.',
    licenses: [
      { type: 'PLS', number: '9123', state: 'CA' },
      { type: 'PLS', number: '22871', state: 'NV' },
    ],
    experience: [
      {
        role: 'Survey Manager', company: 'Pacific Crest Engineering', location: 'Sacramento, CA', start: '2019', end: 'Present',
        bullets: [
          'Signs 120+ boundary, ALTA/NSPS and topographic surveys a year as surveyor in responsible charge',
          'Manages two 3-person field crews and a 4-person CAD team; cut field-to-final turnaround from 15 to 9 days',
          'Moved the office to Trimble Access and TBC, removing double data entry on every job',
        ],
      },
      {
        role: 'Project Surveyor', company: 'Delta Land Surveys', location: 'Stockton, CA', start: '2014', end: '2019',
        bullets: [
          'Prepared 300+ records of survey, corner records and parcel maps',
          'Ran the control network for a 14-mile levee improvement project',
        ],
      },
    ],
    education: [{ degree: 'B.S. Geomatics Engineering', school: 'California State University, Fresno', year: '2013', note: '' }],
    skills: ['Boundary surveys', 'ALTA/NSPS surveys', 'Topographic surveys', 'Construction staking', 'Legal descriptions'],
    software: ['Civil 3D', 'Trimble Business Center', 'Trimble Access', 'Carlson Survey'],
    equipment: ['Trimble R12i GNSS', 'Trimble S7 total station', 'Trimble SX12 scanner'],
    certifications: ['FAA Part 107 Remote Pilot', 'OSHA 10'],
    projects: [
      { name: 'Folsom Ranch Phase 3', client: 'Lennar Homes', type: 'ALTA/NSPS + topo', size: '480 ac' },
      { name: 'American River Levee', client: 'SAFCA', type: 'Control network', size: '14 mi' },
    ],
    publications: [],
  },

  minimal: {
    name: 'Sarah Johnson', credentials: '', title: 'Surveyor Intern',
    location: 'Akron, OH', email: 'sarah.johnson@email.com', phone: '(330) 555-0187',
    links: [],
    summary: 'Recent surveying graduate who passed the FS exam on the first attempt. Two summers on field crews for boundary and construction jobs; comfortable with GNSS, robotic total stations and level loops.',
    licenses: [{ type: 'SI', number: '20482', state: 'OH' }],
    experience: [
      {
        role: 'Survey Intern', company: 'Burgess & Niple', location: 'Akron, OH', start: 'May 2022', end: 'Aug 2022',
        bullets: [
          'Ran rod and GNSS rover on boundary and stakeout jobs for a 3-person crew',
          'Reduced field notes and drafted 12 topographic surveys in Civil 3D',
        ],
      },
      {
        role: 'Field Assistant', company: 'Summit County Engineer', location: 'Akron, OH', start: 'May 2021', end: 'Aug 2021',
        bullets: ['Recovered and documented 40+ road centerline and section monuments'],
      },
    ],
    education: [{ degree: 'B.S. Surveying and Mapping', school: 'The University of Akron', year: '2023', note: 'GPA 3.6 · Student chapter president, Ohio Society of Professional Surveyors' }],
    skills: ['GNSS / RTK', 'Total station operation', 'Differential leveling', 'Deed research', 'Field notes'],
    software: ['Civil 3D', 'Trimble Business Center', 'ArcGIS Pro'],
    equipment: ['Trimble R10', 'Leica TS16'],
    certifications: ['OSHA 10', 'First Aid / CPR'],
    projects: [],
    publications: [],
  },

  executive: {
    name: 'Michael Chen', credentials: 'PLS', title: 'Director of Surveying',
    location: 'Denver, CO', email: 'm.chen@email.com', phone: '(303) 555-0119',
    links: ['linkedin.com/in/michaelchen-pls'],
    summary: 'Surveying executive with 18 years in the field and 9 years leading multi-office survey groups. Grew a 6-person department into a 42-person, three-state practice with $9M in annual revenue while keeping rework under 1%.',
    licenses: [
      { type: 'PLS', number: '38211', state: 'CO' },
      { type: 'PLS', number: '19004', state: 'WY' },
      { type: 'PLS', number: '25560', state: 'UT' },
    ],
    experience: [
      {
        role: 'Director of Surveying', company: 'Front Range Geospatial', location: 'Denver, CO', start: '2017', end: 'Present',
        bullets: [
          'Leads 42 surveyors, technicians and CAD staff across Denver, Cheyenne and Salt Lake City',
          'Grew survey revenue from $2.1M to $9M; won the $10M I-25 corridor mapping contract',
          'Introduced a QA/QC checklist that brought plat rejections below 1%',
        ],
      },
      {
        role: 'Survey Manager', company: 'Mile High Engineering', location: 'Lakewood, CO', start: '2011', end: '2017',
        bullets: [
          'Managed 8 field crews on transportation, utility and land development work',
          'Ran control for the 23-mile RTD commuter rail extension',
        ],
      },
      {
        role: 'Project Surveyor', company: 'Rocky Mountain Surveys', location: 'Boulder, CO', start: '2006', end: '2011',
        bullets: ['Ran boundary, topographic and construction crews; earned PLS in 2010'],
      },
    ],
    education: [{ degree: 'B.S. Civil Engineering', school: 'Colorado State University', year: '2006', note: '' }],
    skills: ['P&L management', 'Business development', 'Team leadership', 'QA/QC programs', 'Public-sector contracts'],
    software: ['Civil 3D', 'Trimble Business Center', 'Deltek Vantagepoint'],
    equipment: [],
    certifications: ['Certified Federal Surveyor (CFedS)', 'FAA Part 107 Remote Pilot'],
    projects: [
      { name: 'I-25 Corridor Mapping', client: 'CDOT', type: 'Mobile LiDAR + control', size: '48 mi' },
      { name: 'RTD N Line Extension', client: 'RTD', type: 'Control + construction', size: '23 mi' },
    ],
    publications: [],
  },

  technical: {
    name: 'Robert Williams', credentials: 'GISP', title: 'GIS & UAS Mapping Specialist',
    location: 'Raleigh, NC', email: 'robert.williams@email.com', phone: '(919) 555-0164',
    links: ['linkedin.com/in/rwilliams-gisp'],
    summary: 'GIS specialist who turns drone and scanner data into survey-grade deliverables. Flies 150+ UAS missions a year and builds the pipelines that turn them into surfaces, orthomosaics and CAD within days.',
    licenses: [],
    experience: [
      {
        role: 'UAS & GIS Lead', company: 'Carolina Geomatics', location: 'Raleigh, NC', start: '2020', end: 'Present',
        bullets: [
          'Flies 150+ UAS mapping missions a year at 2–3 cm accuracy against ground control',
          'Built a Python and FME pipeline that cut photogrammetry processing time by 60%',
          'Runs the firm’s ArcGIS Enterprise portal for 30 users',
        ],
      },
      {
        role: 'GIS Analyst', company: 'Wake County GIS', location: 'Raleigh, NC', start: '2016', end: '2020',
        bullets: [
          'Maintained the parcel fabric for 400,000+ parcels',
          'Automated deed-to-parcel QA reports with ArcPy',
        ],
      },
    ],
    education: [{ degree: 'B.S. Geography, GIS concentration', school: 'North Carolina State University', year: '2016', note: '' }],
    skills: ['Photogrammetry', 'LiDAR processing', 'Parcel fabric', 'Python / ArcPy', 'FME'],
    software: ['ArcGIS Pro', 'QGIS', 'Pix4D', 'Agisoft Metashape', 'Civil 3D'],
    equipment: ['DJI Matrice 350 RTK', 'Zenmuse L2 LiDAR', 'Trimble R12i'],
    certifications: ['GISP', 'FAA Part 107 Remote Pilot', 'Trimble Certified Trainer'],
    projects: [
      { name: 'Neuse River Floodplain', client: 'NC Emergency Mgmt', type: 'UAS LiDAR', size: '1,200 ac' },
      { name: 'Triangle Quarry Volumes', client: 'Wake Stone', type: 'Monthly stockpiles', size: '310 ac' },
    ],
    publications: [],
  },

  timeline: {
    name: 'Jessica Martinez', credentials: 'PLS', title: 'Senior Project Surveyor',
    location: 'San Francisco, CA', email: 'jessica.m@email.com', phone: '(415) 555-0178',
    links: ['linkedin.com/in/jessicamartinez-pls'],
    summary: 'Licensed surveyor with 9 years of steady progress from crew member to project lead. Known for clean boundary resolutions and for training new crew members.',
    licenses: [{ type: 'PLS', number: '9455', state: 'CA' }],
    experience: [
      {
        role: 'Senior Project Surveyor', company: 'Acme Engineering', location: 'San Francisco, CA', start: '2020', end: 'Present',
        bullets: [
          'Leads a team of 5 surveyors on boundary, ALTA/NSPS and topographic projects',
          'Completes 50+ boundary surveys a year',
          'Mentored 3 LSITs through the PLS exam',
        ],
      },
      {
        role: 'Land Surveyor II', company: 'Smith & Associates', location: 'Oakland, CA', start: '2017', end: '2020',
        bullets: [
          'Prepared records of survey and lot line adjustments',
          'Ran construction staking for 6 mid-rise buildings',
        ],
      },
      {
        role: 'Survey Technician', company: 'Bay Area Surveys', location: 'Hayward, CA', start: '2015', end: '2017',
        bullets: ['Crew member on GNSS control and topographic surveys'],
      },
    ],
    education: [{ degree: 'B.S. Civil Engineering', school: 'San José State University', year: '2015', note: '' }],
    skills: ['Boundary resolution', 'ALTA/NSPS surveys', 'Records research', 'Construction staking'],
    software: ['Civil 3D', 'Trimble Business Center', 'Carlson Survey'],
    equipment: ['Leica GS18 GNSS', 'Leica TS16'],
    certifications: ['OSHA 30'],
    projects: [],
    publications: [],
  },

  grid: {
    name: 'David Thompson', credentials: '', title: 'Construction Surveyor',
    location: 'Seattle, WA', email: 'david.thompson@email.com', phone: '(206) 555-0133',
    links: [],
    summary: 'Construction surveyor specializing in high-rise and transit work. Keeps layout ahead of the trades on fast-track jobs and catches design conflicts before concrete is poured.',
    licenses: [{ type: 'LSIT', number: '4471', state: 'WA' }],
    experience: [
      {
        role: 'Lead Construction Surveyor', company: 'Northline Builders', location: 'Seattle, WA', start: '2018', end: 'Present',
        bullets: [
          'Runs layout and as-builts for towers up to 58 stories',
          'Set and maintained the control network for 3.5 miles of light-rail guideway',
          'Caught a 0.3 ft column grid conflict before the pour, saving an estimated $180K in rework',
        ],
      },
      {
        role: 'Survey Technician', company: 'Sound Engineering', location: 'Tacoma, WA', start: '2014', end: '2018',
        bullets: ['Staked curb, utilities and grading on 20+ commercial sites'],
      },
    ],
    education: [{ degree: 'A.A.S. Civil Engineering Technology', school: 'Renton Technical College', year: '2014', note: '' }],
    skills: ['Layout control', 'As-built surveys', 'Machine control models', 'Deformation monitoring', 'Quality control'],
    software: ['Trimble Business Center', 'Civil 3D', 'Trimble Siteworks'],
    equipment: ['Leica TS16', 'Trimble SX12', 'Topcon GT-1200'],
    certifications: ['OSHA 30', 'Trimble Siteworks Certified'],
    projects: [
      { name: 'Downtown Tower Complex', client: 'Skyline Partners', type: 'Building layout', size: '58 stories' },
      { name: 'SR 520 Bridge Approach', client: 'WSDOT', type: 'Construction staking', size: '1.2 mi' },
      { name: 'Metro Rail Extension', client: 'Sound Transit', type: 'Guideway control', size: '3.5 mi' },
    ],
    publications: [],
  },

  academic: {
    name: 'Emily Rodriguez', credentials: 'PhD, RPLS', title: 'Assistant Professor of Geomatics',
    location: 'Corpus Christi, TX', email: 'emily.rodriguez@university.edu', phone: '',
    links: ['orcid.org/0000-0002-1825-0097'],
    summary: 'Geomatics researcher working on machine learning for LiDAR classification and automated detection of boundary evidence. Teaches GNSS surveying and boundary law.',
    licenses: [{ type: 'RPLS', number: '6732', state: 'TX' }],
    experience: [
      {
        role: 'Assistant Professor', company: 'Texas A&M University–Corpus Christi', location: 'Corpus Christi, TX', start: '2023', end: 'Present',
        bullets: [
          'Teaches GNSS Surveying and Boundary Law to 90+ students a year',
          'Principal investigator on a $420K NSF grant for AI-assisted LiDAR classification',
        ],
      },
      {
        role: 'Graduate Researcher', company: 'University of California, Berkeley', location: 'Berkeley, CA', start: '2019', end: '2023',
        bullets: ['Developed a point-cloud segmentation model with 94% accuracy on urban scenes'],
      },
    ],
    education: [
      { degree: 'PhD, Geomatics Engineering', school: 'University of California, Berkeley', year: '2023', note: 'Dissertation: “Advanced LiDAR Processing for Urban Mapping”' },
      { degree: 'M.S., Surveying Engineering', school: 'Texas A&M University', year: '2019', note: '' },
    ],
    skills: ['LiDAR classification', 'Machine learning', 'Geodesy', 'Boundary law'],
    software: ['Python (PyTorch)', 'CloudCompare', 'ArcGIS Pro', 'LAStools'],
    equipment: ['Riegl VZ-400i', 'Leica RTC360'],
    certifications: [],
    projects: [
      { name: 'AI-Assisted LiDAR Classification', client: 'National Science Foundation', type: 'Research grant', size: '$420K' },
    ],
    publications: [
      'Rodriguez, E., Patel, R. & Moore, K. (2023). Machine learning applications in land surveying. Journal of Surveying Engineering, 149(2).',
      'Rodriguez, E. (2022). Automated boundary evidence detection from mobile LiDAR. Surveying and Land Information Science, 81(1).',
      'Rodriguez, E. & Liu, J. (2021). Point-cloud segmentation for dense urban corridors. ISPRS Annals, V-2-2021.',
    ],
  },

  field: {
    name: 'Marcus Hall', credentials: '', title: 'Survey Technician',
    location: 'Boise, ID', email: 'marcus.hall@email.com', phone: '(208) 555-0190',
    links: [],
    summary: 'Survey technician with 3 years of field work on boundary, topographic and construction jobs. Safe, fast on the data collector, and ready to step up to party chief.',
    licenses: [],
    experience: [
      {
        role: 'Survey Technician', company: 'Treasure Valley Land Surveying', location: 'Boise, ID', start: '2022', end: 'Present',
        bullets: [
          'Runs GNSS rover and robotic total station on topographic and boundary surveys',
          'Sets construction stakes for curb, sewer and grading on residential subdivisions',
          'Zero recordable safety incidents in 3 years, including active highway sites',
        ],
      },
      {
        role: 'Rodman', company: 'Snake River Engineering', location: 'Nampa, ID', start: '2021', end: '2022',
        bullets: ['Chained, flagged and held rod for a 3-person crew'],
      },
    ],
    education: [{ degree: 'Certificate, Surveying Technology', school: 'College of Western Idaho', year: '2021', note: '' }],
    skills: ['Construction staking', 'Topographic surveys', 'Monument recovery', 'Traffic control'],
    software: ['Trimble Access', 'Trimble Business Center'],
    equipment: ['Trimble R10', 'Trimble S7', 'Spectra rotating lasers'],
    certifications: ['OSHA 30', 'FAA Part 107 Remote Pilot', 'ATSSA Flagger', 'First Aid / CPR'],
    projects: [],
    publications: [],
  },

  compact: {
    name: 'Amanda Foster', credentials: 'RPLS', title: 'Survey Project Manager',
    location: 'Austin, TX', email: 'amanda.foster@email.com', phone: '(512) 555-0156',
    links: [],
    summary: 'Registered surveyor and project manager with 13 years in land development surveying. Runs budgets, schedules and crews for 40+ concurrent projects.',
    licenses: [{ type: 'RPLS', number: '6789', state: 'TX' }],
    experience: [
      {
        role: 'Project Manager', company: 'Summit Surveying Inc.', location: 'Austin, TX', start: '2018', end: 'Present',
        bullets: [
          'Manages 40+ concurrent land development projects worth $3.5M a year',
          'Delivers 94% of projects on budget',
          'Hires and trains field and office staff',
        ],
      },
      {
        role: 'Land Surveyor', company: 'Valley Engineering', location: 'San Marcos, TX', start: '2013', end: '2018',
        bullets: [
          'Prepared subdivision plats, ALTA/NSPS surveys and easement descriptions',
          'Earned RPLS in 2017',
        ],
      },
      {
        role: 'Survey Technician', company: 'Hill Country Surveying', location: 'Dripping Springs, TX', start: '2011', end: '2013',
        bullets: [],
      },
    ],
    education: [{ degree: 'B.S. Geographic Information Science', school: 'Texas A&M University–Corpus Christi', year: '2011', note: '' }],
    skills: ['Project management', 'Subdivision platting', 'ALTA/NSPS surveys', 'Client relations'],
    software: ['Civil 3D', 'Trimble Business Center', 'Microsoft Project'],
    equipment: ['Trimble R12', 'Trimble S9'],
    certifications: ['OSHA 10'],
    projects: [],
    publications: [],
  },
};
