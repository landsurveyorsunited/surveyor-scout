


import { Company } from '../types.ts';

// This is a static mapping of cities to approximate lat/lng coordinates.
export const geocodeCache: { [key: string]: { lat: number, lng: number } } = {
    // State Centers (for fallbacks)
    'Center, AL': { lat: 32.3182, lng: -86.9023 }, 'Center, AK': { lat: 63.5888, lng: -154.4931 }, 'Center, AZ': { lat: 34.0489, lng: -111.0937 }, 'Center, AR': { lat: 35.2010, lng: -91.8318 }, 'Center, CA': { lat: 36.7783, lng: -119.4179 },
    'Center, CO': { lat: 39.5501, lng: -105.7821 }, 'Center, CT': { lat: 41.6032, lng: -73.0877 }, 'Center, DE': { lat: 38.9108, lng: -75.5277 }, 'Center, FL': { lat: 27.6648, lng: -81.5158 }, 'Center, GA': { lat: 32.1656, lng: -82.9001 },
    'Center, HI': { lat: 19.8968, lng: -155.5828 }, 'Center, ID': { lat: 44.0682, lng: -114.7420 }, 'Center, IL': { lat: 40.6331, lng: -89.3985 }, 'Center, IN': { lat: 40.2672, lng: -86.1349 }, 'Center, IA': { lat: 41.8780, lng: -93.0977 },
    'Center, KS': { lat: 39.0119, lng: -98.4842 }, 'Center, KY': { lat: 37.8393, lng: -84.2700 }, 'Center, LA': { lat: 31.2448, lng: -92.1450 }, 'Center, ME': { lat: 45.2538, lng: -69.4455 }, 'Center, MD': { lat: 39.0458, lng: -76.6413 },
    'Center, MA': { lat: 42.4072, lng: -71.3824 }, 'Center, MI': { lat: 44.3148, lng: -85.6024 }, 'Center, MN': { lat: 46.7296, lng: -94.6859 }, 'Center, MS': { lat: 32.3547, lng: -89.3985 }, 'Center, MO': { lat: 37.9643, lng: -91.8318 },
    'Center, MT': { lat: 46.8797, lng: -110.3626 }, 'Center, NE': { lat: 41.1254, lng: -98.2681 }, 'Center, NV': { lat: 38.8026, lng: -116.4194 }, 'Center, NH': { lat: 43.1939, lng: -71.5724 }, 'Center, NJ': { lat: 40.0583, lng: -74.4057 },
    'Center, NM': { lat: 34.5199, lng: -105.8701 }, 'Center, NY': { lat: 40.7128, lng: -74.0060 }, 'Center, NC': { lat: 35.7596, lng: -79.0193 }, 'Center, ND': { lat: 47.5515, lng: -101.0020 }, 'Center, OH': { lat: 40.4173, lng: -82.9071 },
    'Center, OK': { lat: 35.0078, lng: -97.0929 }, 'Center, OR': { lat: 43.8041, lng: -120.5542 }, 'Center, PA': { lat: 41.2033, lng: -77.1945 }, 'Center, RI': { lat: 41.5801, lng: -71.4774 }, 'Center, SC': { lat: 33.8361, lng: -81.1637 },
    'Center, SD': { lat: 44.3668, lng: -100.3538 }, 'Center, TN': { lat: 35.5175, lng: -86.5804 }, 'Center, TX': { lat: 31.9686, lng: -99.9018 }, 'Center, UT': { lat: 39.3210, lng: -111.0937 }, 'Center, VT': { lat: 44.5588, lng: -72.5778 },
    'Center, VA': { lat: 37.4316, lng: -78.6569 }, 'Center, WA': { lat: 47.7511, lng: -120.7401 }, 'Center, WV': { lat: 38.5976, lng: -80.4549 }, 'Center, WI': { lat: 43.7844, lng: -88.7879 }, 'Center, WY': { lat: 43.0760, lng: -107.2903 },

    // Alabama
    'Northport, AL': { lat: 33.26, lng: -87.59 }, 'Mobile, AL': { lat: 30.69, lng: -88.04 }, 'Birmingham, AL': { lat: 33.52, lng: -86.81 }, 'Huntsville, AL': { lat: 34.73, lng: -86.58 }, 'Opelika, AL': { lat: 32.64, lng: -85.37 }, 'Prattville, AL': { lat: 32.46, lng: -86.45 }, 'Hoover, AL': { lat: 33.40, lng: -86.80 }, 'Spanish Fort, AL': { lat: 30.66, lng: -87.91 }, 'Auburn, AL': { lat: 32.60, lng: -85.48 }, 'Montgomery, AL': { lat: 32.36, lng: -86.30 }, 'Tuscaloosa, AL': { lat: 33.21, lng: -87.56 },
    // Alaska
    'Wasilla, AK': { lat: 61.58, lng: -149.43 }, 'Palmer, AK': { lat: 61.60, lng: -149.11 }, 'Anchorage, AK': { lat: 61.21, lng: -149.90 }, 'Kodiak, AK': { lat: 57.79, lng: -152.40 }, 'Fairbanks, AK': { lat: 64.84, lng: -147.71 }, 'Juneau, AK': { lat: 58.30, lng: -134.41 }, 'Sitka, AK': { lat: 57.05, lng: -135.33 },
    // Arizona
    'Flagstaff, AZ': { lat: 35.19, lng: -111.65 }, 'Phoenix, AZ': { lat: 33.44, lng: -112.07 }, 'Glendale, AZ': { lat: 33.53, lng: -112.18 }, 'Tucson, AZ': { lat: 32.22, lng: -110.97 }, 'Cave Creek, AZ': { lat: 33.83, lng: -111.95 }, 'Queen Creek, AZ': { lat: 33.24, lng: -111.63 }, 'Show Low, AZ': { lat: 34.25, lng: -110.02 }, 'Scottsdale, AZ': { lat: 33.49, lng: -111.92 }, 'Mesa, AZ': { lat: 33.41, lng: -111.83 }, 'Chandler, AZ': { lat: 33.30, lng: -111.84 },
    // Arkansas
    'Fayetteville, AR': { lat: 36.08, lng: -94.17 }, 'Benton, AR': { lat: 34.56, lng: -92.58 }, 'Bryant, AR': { lat: 34.60, lng: -92.48 }, 'Alma, AR': { lat: 35.48, lng: -94.22 }, 'Searcy, AR': { lat: 35.25, lng: -91.73 }, 'Jonesboro, AR': { lat: 35.84, lng: -90.70 }, 'Little Rock, AR': { lat: 34.74, lng: -92.28 }, 'Conway, AR': { lat: 35.08, lng: -92.44 }, 'Fort Smith, AR': { lat: 35.38, lng: -94.39 },
    // California
    'Three Rivers, CA': { lat: 36.45, lng: -118.89 }, 'Los Angeles, CA': { lat: 34.05, lng: -118.24 }, 'Tahoe City, CA': { lat: 39.17, lng: -120.14 }, 'San Rafael, CA': { lat: 37.97, lng: -122.53 }, 'Tehachapi, CA': { lat: 35.13, lng: -118.44 }, 'Rancho Cucamonga, CA': { lat: 34.10, lng: -117.59 }, 'Clovis, CA': { lat: 36.82, lng: -119.70 }, 'Murrieta, CA': { lat: 33.55, lng: -117.20 }, 'San Francisco, CA': { lat: 37.77, lng: -122.41 }, 'Folsom, CA': { lat: 38.67, lng: -121.17 }, 'San Diego, CA': { lat: 32.71, lng: -117.16 }, 'San Jose, CA': { lat: 37.33, lng: -121.88 }, 'Sacramento, CA': { lat: 38.58, lng: -121.49 }, 'Fresno, CA': { lat: 36.73, lng: -119.78 },
    // Colorado
    'Boulder, CO': { lat: 40.01, lng: -105.27 }, 'Denver, CO': { lat: 39.73, lng: -104.99 }, 'Colorado Springs, CO': { lat: 38.83, lng: -104.82 }, 'Fort Collins, CO': { lat: 40.58, lng: -105.08 }, 'Grand Junction, CO': { lat: 39.06, lng: -108.59 }, 'Durango, CO': { lat: 37.27, lng: -107.88 }, 'Aspen, CO': { lat: 39.19, lng: -106.81 }, 'Pueblo, CO': { lat: 38.25, lng: -104.60 }, 'Aurora, CO': { lat: 39.72, lng: -104.83 },
    // Connecticut
    'Stamford, CT': { lat: 41.05, lng: -73.53 }, 'Danbury, CT': { lat: 41.39, lng: -73.45 }, 'Cheshire, CT': { lat: 41.50, lng: -72.90 }, 'Meriden, CT': { lat: 41.53, lng: -72.80 }, 'Rocky Hill, CT': { lat: 41.67, lng: -72.64 }, 'New London, CT': { lat: 41.35, lng: -72.10 }, 'Waterbury, CT': { lat: 41.55, lng: -73.04 }, 'Norwalk, CT': { lat: 41.11, lng: -73.40 }, 'Bridgeport, CT': { lat: 41.16, lng: -73.18 }, 'Hartford, CT': { lat: 41.76, lng: -72.67 },
    // Delaware
    'Newark, DE': { lat: 39.68, lng: -75.74 }, 'Wilmington, DE': { lat: 39.74, lng: -75.54 }, 'Dover, DE': { lat: 39.15, lng: -75.52 }, 'Middletown, DE': { lat: 39.44, lng: -75.71 }, 'Georgetown, DE': { lat: 38.69, lng: -75.38 },
    // Florida
    'Dothan, FL': { lat: 31.22, lng: -85.39 }, 'Orlando, FL': { lat: 28.53, lng: -81.37 }, 'Tampa, FL': { lat: 27.95, lng: -82.45 }, 'Jacksonville, FL': { lat: 30.33, lng: -81.65 }, 'Miami, FL': { lat: 25.76, lng: -80.19 }, 'Fort Lauderdale, FL': { lat: 26.12, lng: -80.13 }, 'Naples, FL': { lat: 26.14, lng: -81.79 }, 'Tallahassee, FL': { lat: 30.43, lng: -84.28 }, 'Gainesville, FL': { lat: 29.65, lng: -82.32 },
    // Georgia
    'Valdosta, GA': { lat: 30.83, lng: -83.27 }, 'Atlanta, GA': { lat: 33.74, lng: -84.38 }, 'Savannah, GA': { lat: 32.08, lng: -81.09 }, 'Peachtree Corners, GA': { lat: 33.97, lng: -84.21 }, 'Augusta, GA': { lat: 33.47, lng: -81.97 }, 'Macon, GA': { lat: 32.84, lng: -83.63 }, 'Columbus, GA': { lat: 32.46, lng: -84.98 }, 'Warner Robins, GA': { lat: 32.61, lng: -83.62 },
    // Hawaii
    'Pahoa, HI': { lat: 19.49, lng: -154.95 }, 'Honolulu, HI': { lat: 21.30, lng: -157.85 }, 'Hilo, HI': { lat: 19.72, lng: -155.09 }, 'Kailua Kona, HI': { lat: 19.64, lng: -155.99 }, 'Wailuku, HI': { lat: 20.89, lng: -156.50 }, 'Lihue, HI': { lat: 21.97, lng: -159.36 },
    // Idaho
    'Idaho Falls, ID': { lat: 43.49, lng: -112.03 }, 'Boise, ID': { lat: 43.61, lng: -116.20 }, 'Coeur d\'Alene, ID': { lat: 47.67, lng: -116.78 }, 'Pocatello, ID': { lat: 42.87, lng: -112.44 }, 'Twin Falls, ID': { lat: 42.56, lng: -114.46 }, 'Nampa, ID': { lat: 43.54, lng: -116.56 }, 'Meridian, ID': { lat: 43.61, lng: -116.39 }, 'Rexburg, ID': { lat: 43.82, lng: -111.78 }, 'Sandpoint, ID': { lat: 48.27, lng: -116.55 },
    // Illinois
    'Lake Zurich, IL': { lat: 42.19, lng: -88.08 }, 'Peoria, IL': { lat: 40.69, lng: -89.58 }, 'Crystal Lake, IL': { lat: 42.24, lng: -88.31 }, 'Vernon Hills, IL': { lat: 42.22, lng: -87.95 }, 'Chicago, IL': { lat: 41.87, lng: -87.62 }, 'Springfield, IL': { lat: 39.78, lng: -89.65 }, 'Champaign, IL': { lat: 40.11, lng: -88.24 }, 'Bloomington, IL': { lat: 40.48, lng: -88.99 }, 'Rockford, IL': { lat: 42.27, lng: -89.09 },
    // Indiana
    'Greensburg, IN': { lat: 39.33, lng: -85.48 }, 'Indianapolis, IN': { lat: 39.76, lng: -86.15 }, 'Fort Wayne, IN': { lat: 41.07, lng: -85.13 }, 'Evansville, IN': { lat: 37.97, lng: -87.55 }, 'New Albany, IN': { lat: 38.28, lng: -85.82 }, 'South Bend, IN': { lat: 41.67, lng: -86.25 },
    // Iowa
    'Des Moines, IA': { lat: 41.60, lng: -93.60 }, 'Ankeny, IA': { lat: 41.72, lng: -93.60 }, 'Cedar Rapids, IA': { lat: 41.97, lng: -91.66 }, 'Iowa City, IA': { lat: 41.66, lng: -91.53 }, 'West Des Moines, IA': { lat: 41.57, lng: -93.71 }, 'Davenport, IA': { lat: 41.52, lng: -90.57 }, 'Waterloo, IA': { lat: 42.49, lng: -92.34 }, 'Dubuque, IA': { lat: 42.50, lng: -90.66 },
    // Kansas
    'Topeka, KS': { lat: 39.01, lng: -95.67 }, 'Overland Park, KS': { lat: 38.8, lng: -94.81 }, 'Wichita, KS': { lat: 37.69, lng: -97.33 }, 'Kansas City, KS': { lat: 39.11, lng: -94.62 },
    // Kentucky
    'Louisville, KY': { lat: 38.25, lng: -85.75 }, 'Lexington, KY': { lat: 38.04, lng: -84.50 }, 'Bowling Green, KY': { lat: 36.96, lng: -86.44 },
    // Louisiana
    'New Orleans, LA': { lat: 29.95, lng: -90.07 }, 'Baton Rouge, LA': { lat: 30.45, lng: -91.18 }, 'Shreveport, LA': { lat: 32.52, lng: -93.75 }, 'Lafayette, LA': { lat: 30.22, lng: -92.01 },
    // Maine
    'Portland, ME': { lat: 43.66, lng: -70.25 }, 'Augusta, ME': { lat: 44.31, lng: -69.77 }, 'Bangor, ME': { lat: 44.80, lng: -68.77 },
    // Maryland
    'Baltimore, MD': { lat: 39.29, lng: -76.61 }, 'Annapolis, MD': { lat: 38.97, lng: -76.49 }, 'Silver Spring, MD': { lat: 38.99, lng: -77.02 },
    // Massachusetts
    'Boston, MA': { lat: 42.36, lng: -71.05 }, 'Worcester, MA': { lat: 42.26, lng: -71.79 }, 'Springfield, MA': { lat: 42.10, lng: -72.58 },
    // Michigan
    'Detroit, MI': { lat: 42.33, lng: -83.04 }, 'Lansing, MI': { lat: 42.73, lng: -84.55 }, 'Grand Rapids, MI': { lat: 42.96, lng: -85.66 }, 'Ann Arbor, MI': { lat: 42.28, lng: -83.74 },
    // Minnesota
    'Minneapolis, MN': { lat: 44.97, lng: -93.26 }, 'Duluth, MN': { lat: 46.87, lng: -92.10 }, 'Saint Paul, MN': { lat: 44.95, lng: -93.09 }, 'Rochester, MN': { lat: 44.01, lng: -92.47 },
    // Mississippi
    'Jackson, MS': { lat: 32.35, lng: -90.18 }, 'Gulfport, MS': { lat: 30.38, lng: -88.55 }, 'Biloxi, MS': { lat: 30.39, lng: -88.88 },
    // Missouri
    'Kansas City, MO': { lat: 39.09, lng: -94.57 }, 'St. Louis, MO': { lat: 38.62, lng: -90.19 }, 'Springfield, MO': { lat: 37.20, lng: -93.29 },
    // Montana
    'Billings, MT': { lat: 45.78, lng: -108.50 }, 'Helena, MT': { lat: 46.59, lng: -112.03 }, 'Missoula, MT': { lat: 46.87, lng: -113.99 },
    // Nebraska
    'Omaha, NE': { lat: 41.25, lng: -95.93 }, 'Lincoln, NE': { lat: 40.81, lng: -96.70 },
    // Nevada
    'Las Vegas, NV': { lat: 36.16, lng: -115.13 }, 'Reno, NV': { lat: 39.52, lng: -119.81 }, 'Henderson, NV': { lat: 36.03, lng: -114.98 },
    // New Hampshire
    'Manchester, NH': { lat: 43.13, lng: -71.45 }, 'Nashua, NH': { lat: 42.85, lng: -71.46 }, 'Concord, NH': { lat: 43.20, lng: -71.53 },
    // New Jersey
    'Jersey City, NJ': { lat: 40.72, lng: -74.07 }, 'Cherry Hill, NJ': { lat: 39.92, lng: -75.02 }, 'Morristown, NJ': { lat: 40.79, lng: -74.48 }, 'Princeton, NJ': { lat: 40.34, lng: -74.66 }, 'Newark, NJ': { lat: 40.73, lng: -74.17 }, 'Trenton, NJ': { lat: 40.22, lng: -74.74 },
    // New Mexico
    'Santa Fe, NM': { lat: 35.68, lng: -105.93 }, 'Roswell, NM': { lat: 33.39, lng: -104.52 }, 'Albuquerque, NM': { lat: 35.08, lng: -106.65 }, 'Las Cruces, NM': { lat: 32.31, lng: -106.77 },
    // New York
    'Albany, NY': { lat: 42.65, lng: -73.75 }, 'Buffalo, NY': { lat: 42.88, lng: -78.87 }, 'Rochester, NY': { lat: 43.15, lng: -77.61 }, 'New York City, NY': { lat: 40.71, lng: -74.00 }, 'Syracuse, NY': { lat: 43.04, lng: -76.14 }, 'Yonkers, NY': { lat: 40.93, lng: -73.89 },
    // North Carolina
    'Asheville, NC': { lat: 35.59, lng: -82.55 }, 'Greensboro, NC': { lat: 36.07, lng: -79.79 }, 'Wilmington, NC': { lat: 34.22, lng: -77.94 }, 'Charlotte, NC': { lat: 35.22, lng: -80.84 }, 'Raleigh, NC': { lat: 35.77, lng: -78.63 }, 'Durham, NC': { lat: 35.99, lng: -78.89 },
    // North Dakota
    'Grand Forks, ND': { lat: 47.92, lng: -97.03 }, 'Minot, ND': { lat: 48.23, lng: -101.29 }, 'Fargo, ND': { lat: 46.87, lng: -96.78 }, 'Bismarck, ND': { lat: 46.80, lng: -100.78 },
    // Ohio
    'Cincinnati, OH': { lat: 39.10, lng: -84.51 }, 'Dayton, OH': { lat: 39.75, lng: -84.19 }, 'Toledo, OH': { lat: 41.66, lng: -83.55 }, 'Columbus, OH': { lat: 39.96, lng: -83.00 }, 'Cleveland, OH': { lat: 41.49, lng: -81.69 }, 'Akron, OH': { lat: 41.08, lng: -81.51 },
    // Oklahoma
    'Norman, OK': { lat: 35.22, lng: -97.43 }, 'Lawton, OK': { lat: 34.60, lng: -98.39 }, 'Broken Arrow, OK': { lat: 36.04, lng: -95.78 }, 'Oklahoma City, OK': { lat: 35.46, lng: -97.51 }, 'Tulsa, OK': { lat: 36.15, lng: -95.99 },
    // Oregon
    'Eugene, OR': { lat: 44.05, lng: -123.08 }, 'Salem, OR': { lat: 44.94, lng: -123.03 }, 'Gresham, OR': { lat: 45.50, lng: -122.43 }, 'Portland, OR': { lat: 45.51, lng: -122.67 }, 'Bend, OR': { lat: 44.05, lng: -121.31 },
    // Pennsylvania
    'Harrisburg, PA': { lat: 40.27, lng: -76.88 }, 'Lancaster, PA': { lat: 40.03, lng: -76.30 }, 'Allentown, PA': { lat: 40.60, lng: -75.47 }, 'Philadelphia, PA': { lat: 39.95, lng: -75.16 }, 'Pittsburgh, PA': { lat: 40.44, lng: -79.99 }, 'Erie, PA': { lat: 42.12, lng: -80.08 },
    // Rhode Island
    'Cranston, RI': { lat: 41.77, lng: -71.45 }, 'Warwick, RI': { lat: 41.70, lng: -71.41 }, 'Providence, RI': { lat: 41.82, lng: -71.41 }, 'Newport, RI': { lat: 41.49, lng: -71.31 },
    // South Carolina
    'Greenville, SC': { lat: 34.85, lng: -82.39 }, 'Myrtle Beach, SC': { lat: 33.68, lng: -78.88 }, 'Rock Hill, SC': { lat: 34.92, lng: -81.02 }, 'Charleston, SC': { lat: 32.77, lng: -79.93 }, 'Columbia, SC': { lat: 34.00, lng: -81.03 },
    // South Dakota
    'Rapid City, SD': { lat: 44.08, lng: -103.23 }, 'Aberdeen, SD': { lat: 45.46, lng: -98.48 }, 'Sioux Falls, SD': { lat: 43.54, lng: -96.73 }, 'Pierre, SD': { lat: 44.36, lng: -100.35 },
    // Tennessee
    'Knoxville, TN': { lat: 35.96, lng: -83.92 }, 'Chattanooga, TN': { lat: 35.04, lng: -85.30 }, 'Clarksville, TN': { lat: 36.52, lng: -87.35 }, 'Nashville, TN': { lat: 36.16, lng: -86.78 }, 'Memphis, TN': { lat: 35.14, lng: -90.04 },
    // Texas
    'Austin, TX': { lat: 30.26, lng: -97.74 }, 'San Antonio, TX': { lat: 29.42, lng: -98.49 }, 'Fort Worth, TX': { lat: 32.75, lng: -97.33 }, 'Houston, TX': { lat: 29.76, lng: -95.36 }, 'Dallas, TX': { lat: 32.77, lng: -96.79 }, 'El Paso, TX': { lat: 31.76, lng: -106.48 }, 'Arlington, TX': { lat: 32.73, lng: -97.10 }, 'Corpus Christi, TX': { lat: 27.80, lng: -97.39 },
    // Utah
    'Ogden, UT': { lat: 41.22, lng: -111.97 }, 'St. George, UT': { lat: 37.10, lng: -113.58 }, 'Logan, UT': { lat: 41.73, lng: -111.83 }, 'Salt Lake City, UT': { lat: 40.76, lng: -111.89 }, 'Provo, UT': { lat: 40.23, lng: -111.65 },
    // Vermont
    'Rutland, VT': { lat: 43.61, lng: -72.97 }, 'South Burlington, VT': { lat: 44.46, lng: -73.17 }, 'Burlington, VT': { lat: 44.47, lng: -73.21 }, 'Montpelier, VT': { lat: 44.26, lng: -72.57 },
    // Virginia
    'Arlington, VA': { lat: 38.89, lng: -77.08 }, 'Norfolk, VA': { lat: 36.85, lng: -76.28 }, 'Alexandria, VA': { lat: 38.80, lng: -77.04 }, 'Virginia Beach, VA': { lat: 36.85, lng: -75.97 }, 'Richmond, VA': { lat: 37.54, lng: -77.43 }, 'Chesapeake, VA': { lat: 36.76, lng: -76.28 },
    // Washington
    'Spokane, WA': { lat: 47.65, lng: -117.42 }, 'Bellevue, WA': { lat: 47.61, lng: -122.20 }, 'Vancouver, WA': { lat: 45.63, lng: -122.67 }, 'Seattle, WA': { lat: 47.60, lng: -122.33 }, 'Tacoma, WA': { lat: 47.25, lng: -122.44 },
    // West Virginia
    'Huntington, WV': { lat: 38.41, lng: -82.44 }, 'Wheeling, WV': { lat: 40.06, lng: -80.72 }, 'Charleston, WV': { lat: 38.34, lng: -81.63 }, 'Morgantown, WV': { lat: 39.62, lng: -79.95 },
    // Wisconsin
    'Green Bay, WI': { lat: 44.51, lng: -88.01 }, 'Eau Claire, WI': { lat: 44.81, lng: -91.49 }, 'Appleton, WI': { lat: 44.26, lng: -88.41 }, 'Madison, WI': { lat: 43.07, lng: -89.38 }, 'Milwaukee, WI': { lat: 43.03, lng: -87.90 },
    // Wyoming
    'Gillette, WY': { lat: 44.29, lng: -105.50 }, 'Laramie, WY': { lat: 41.31, lng: -105.59 }, 'Jackson, WY': { lat: 43.47, lng: -110.76 }, 'Cheyenne, WY': { lat: 41.13, lng: -104.82 }, 'Casper, WY': { lat: 42.86, lng: -106.31 },
};

/**
 * Live directory data, loaded from the backend (server.js → /api/companies).
 * The array is mutated in place so existing synchronous readers keep working;
 * listen for COMPANIES_EVENT to know when it changed.
 */
import { api } from './api.ts';

export const companies: Company[] = [];
export const COMPANIES_EVENT = 'ss:companies-updated';
let loadPromise: Promise<Company[]> | null = null;
let loaded = false;

export const isDirectoryLoaded = () => loaded;

export function notifyCompaniesChanged() {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(COMPANIES_EVENT));
}

export async function loadCompanies(force = false): Promise<Company[]> {
  if (loadPromise && !force) return loadPromise;
  loadPromise = (async () => {
    try {
      const hydratedIds=force?companies.filter(c=>c.detailsLoaded).map(c=>c.id):[];
      let cursor: string|null=null;
      const collected: Company[]=[];
      do {
        const res = await api<{companies:Company[];nextCursor:string|null}>(`/api/companies?summary=1&limit=200${cursor?'&after='+encodeURIComponent(cursor):''}`);
        collected.push(...res.companies);
        companies.splice(0,companies.length,...collected.map(c=>(!force&&companies.find(old=>old.id===c.id&&old.detailsLoaded))||c));
        cursor=res.nextCursor;
        notifyCompaniesChanged();
      }while(cursor);
      await Promise.allSettled(hydratedIds.map(id=>loadCompany(id,true)));
      loaded = true;
      notifyCompaniesChanged();
    } catch (err) {
      console.warn('Could not load the directory:', err);
      loadPromise = null;
    }
    return companies;
  })();
  return loadPromise;
}

const detailRequests=new Map<string,Promise<Company>>();
export function loadCompany(id:string,force=false):Promise<Company>{
  const current=companies.find(c=>c.id===id||c.slug===id);
  if(!force&&(current as any)?.detailsLoaded)return Promise.resolve(current!);
  if(detailRequests.has(id)&&!force)return detailRequests.get(id)!;
  const request=api<{company:Company}>(`/api/companies/${encodeURIComponent(id)}`).then(({company})=>{
    const index=companies.findIndex(c=>c.id===company.id);
    if(index>=0)companies[index]=company;else companies.push(company);
    notifyCompaniesChanged();return company;
  }).finally(()=>detailRequests.delete(id));
  detailRequests.set(id,request);return request;
}
