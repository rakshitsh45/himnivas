-- ============================================================================
-- Migration 1: Pan-India Location Columns, Directory & Server Normalization
-- Backward-compatible, additive-only migration. Preserves all existing rows,
-- IDs, ownership, payments, coupons, bookings, and RLS policies.
-- ============================================================================

-- 1. Add country & state to listings and community POIs (safe defaults preserve HP rows)
alter table public.listings
  add column if not exists country text not null default 'India',
  add column if not exists state text not null default 'Himachal Pradesh';

alter table public.hp_community_pois
  add column if not exists country text not null default 'India',
  add column if not exists state text not null default 'Himachal Pradesh';

create index if not exists idx_listings_state_city
  on public.listings (state, city)
  where status = 'approved';

create index if not exists idx_community_pois_state
  on public.hp_community_pois (state);

-- 2. Maintainable, dynamically manageable India States/UTs & Districts directory
create table if not exists public.india_locations (
  id text primary key,
  country text not null default 'India',
  state_name text unique not null,
  state_type text not null check (state_type in ('State', 'Union Territory')),
  state_code text not null,
  center_lat double precision not null,
  center_lng double precision not null,
  districts text[] not null default '{}',
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.india_locations enable row level security;

drop policy if exists "Public read active india locations" on public.india_locations;
create policy "Public read active india locations"
  on public.india_locations for select
  to anon, authenticated
  using (is_active = true);

-- Seed all 28 States and 8 Union Territories with official districts
insert into public.india_locations (id, country, state_name, state_type, state_code, center_lat, center_lng, districts)
values
  ('andhra-pradesh', 'India', 'Andhra Pradesh', 'State', 'AP', 15.9129, 79.7400, array[
    'Alluri Sitharama Raju', 'Anakapalli', 'Ananthapuramu', 'Annamayya', 'Bapatla',
    'Chittoor', 'Dr. B.R. Ambedkar Konaseema', 'East Godavari', 'Eluru', 'Guntur',
    'Kakinada', 'Krishna', 'Kurnool', 'Nandyal', 'NTR', 'Palnadu',
    'Parvathipuram Manyam', 'Prakasam', 'Sri Potti Sriramulu Nellore', 'Sri Sathya Sai',
    'Srikakulam', 'Tirupati', 'Visakhapatnam', 'Vizianagaram', 'West Godavari', 'YSR Kadapa'
  ]),
  ('arunachal-pradesh', 'India', 'Arunachal Pradesh', 'State', 'AR', 28.2180, 94.7278, array[
    'Anjaw', 'Bichom', 'Changlang', 'Dibang Valley', 'East Kameng', 'East Siang',
    'Itanagar Capital Complex', 'Kamle', 'Keyi Panyor', 'Kra Daadi', 'Kurung Kumey',
    'Lepa Rada', 'Lohit', 'Longding', 'Lower Dibang Valley', 'Lower Siang',
    'Lower Subansiri', 'Namsai', 'Pakke-Kessang', 'Papum Pare', 'Shi-Yomi',
    'Siang', 'Tawang', 'Tirap', 'Upper Siang', 'Upper Subansiri', 'West Kameng', 'West Siang'
  ]),
  ('assam', 'India', 'Assam', 'State', 'AS', 26.2006, 92.9376, array[
    'Bajali', 'Baksa', 'Barpeta', 'Biswanath', 'Bongaigaon', 'Cachar',
    'Charaideo', 'Chirang', 'Darrang', 'Dhemaji', 'Dhubri', 'Dibrugarh',
    'Dima Hasao', 'Goalpara', 'Golaghat', 'Hailakandi', 'Hojai', 'Jorhat',
    'Kamrup', 'Kamrup Metropolitan', 'Karbi Anglong', 'Karimganj', 'Kokrajhar',
    'Lakhimpur', 'Majuli', 'Morigaon', 'Nagaon', 'Nalbari', 'Sivasagar',
    'Sonitpur', 'South Salmara-Mankachar', 'Tamulpur', 'Tinsukia', 'Udalguri', 'West Karbi Anglong'
  ]),
  ('bihar', 'India', 'Bihar', 'State', 'BR', 25.0961, 85.3131, array[
    'Araria', 'Arwal', 'Aurangabad', 'Banka', 'Begusarai', 'Bhagalpur',
    'Bhojpur', 'Buxar', 'Darbhanga', 'East Champaran', 'Gaya', 'Gopalganj',
    'Jamui', 'Jehanabad', 'Kaimur', 'Katihar', 'Khagaria', 'Kishanganj',
    'Lakhisarai', 'Madhepura', 'Madhubani', 'Munger', 'Muzaffarpur', 'Nalanda',
    'Nawada', 'Patna', 'Purnia', 'Rohtas', 'Saharsa', 'Samastipur', 'Saran',
    'Sheikhpura', 'Sheohar', 'Sitamarhi', 'Siwan', 'Supaul', 'Vaishali', 'West Champaran'
  ]),
  ('chhattisgarh', 'India', 'Chhattisgarh', 'State', 'CG', 21.2787, 81.8661, array[
    'Balod', 'Baloda Bazar', 'Balrampur', 'Bastar', 'Bemetara', 'Bijapur',
    'Bilaspur', 'Dantewada', 'Dhamtari', 'Durg', 'Gariaband', 'Gaurela-Pendra-Marwahi',
    'Janjgir-Champa', 'Jashpur', 'Kabirdham', 'Kanker', 'Khairagarh-Chhuikhadan-Gandai',
    'Kondagaon', 'Korba', 'Koriya', 'Mahasamund', 'Manendragarh-Chirmiri-Bharatpur',
    'Mohla-Manpur-Ambagarh Chowki', 'Mungeli', 'Narayanpur', 'Raigarh', 'Raipur',
    'Rajnandgaon', 'Sakti', 'Sarangarh-Bilaigarh', 'Sukma', 'Surajpur', 'Surguja'
  ]),
  ('goa', 'India', 'Goa', 'State', 'GA', 15.2993, 74.1240, array[
    'North Goa', 'South Goa'
  ]),
  ('gujarat', 'India', 'Gujarat', 'State', 'GJ', 22.2587, 71.1924, array[
    'Ahmedabad', 'Amreli', 'Anand', 'Aravalli', 'Banaskantha', 'Bharuch',
    'Bhavnagar', 'Botad', 'Chhota Udaipur', 'Dahod', 'Dang', 'Devbhoomi Dwarka',
    'Gandhinagar', 'Gir Somnath', 'Jamnagar', 'Junagadh', 'Kheda', 'Kutch',
    'Mahisagar', 'Mehsana', 'Morbi', 'Narmada', 'Navsari', 'Panchmahal',
    'Patan', 'Porbandar', 'Rajkot', 'Sabarkantha', 'Surat', 'Surendranagar',
    'Tapi', 'Vadodara', 'Valsad'
  ]),
  ('haryana', 'India', 'Haryana', 'State', 'HR', 29.0588, 76.0856, array[
    'Ambala', 'Bhiwani', 'Charkhi Dadri', 'Faridabad', 'Fatehabad', 'Gurugram',
    'Hisar', 'Jhajjar', 'Jind', 'Kaithal', 'Karnal', 'Kurukshetra', 'Mahendragarh',
    'Nuh', 'Palwal', 'Panchkula', 'Panipat', 'Rewari', 'Rohtak', 'Sirsa',
    'Sonipat', 'Yamunanagar'
  ]),
  ('himachal-pradesh', 'India', 'Himachal Pradesh', 'State', 'HP', 31.8500, 77.1500, array[
    'Bilaspur', 'Chamba', 'Hamirpur', 'Kangra', 'Kinnaur', 'Kullu',
    'Lahaul and Spiti', 'Mandi', 'Shimla', 'Sirmaur', 'Solan', 'Una'
  ]),
  ('jharkhand', 'India', 'Jharkhand', 'State', 'JH', 23.6102, 85.2799, array[
    'Bokaro', 'Chatra', 'Deoghar', 'Dhanbad', 'Dumka', 'East Singhbhum',
    'Garhwa', 'Giridih', 'Godda', 'Gumla', 'Hazaribagh', 'Jamtara',
    'Khunti', 'Koderma', 'Latehar', 'Lohardaga', 'Pakur', 'Palamu',
    'Ramgarh', 'Ranchi', 'Sahibganj', 'Seraikela Kharsawan', 'Simdega', 'West Singhbhum'
  ]),
  ('karnataka', 'India', 'Karnataka', 'State', 'KA', 15.3173, 75.7139, array[
    'Bagalkot', 'Ballari', 'Belagavi', 'Bengaluru Rural', 'Bengaluru Urban',
    'Bidar', 'Chamarajanagar', 'Chikkaballapur', 'Chikkamagaluru', 'Chitradurga',
    'Dakshina Kannada', 'Davanagere', 'Dharwad', 'Gadag', 'Hassan', 'Haveri',
    'Kalaburagi', 'Kodagu', 'Kolar', 'Koppal', 'Mandya', 'Mysuru', 'Raichur',
    'Ramanagara', 'Shivamogga', 'Tumakuru', 'Udupi', 'Uttara Kannada',
    'Vijayanagara', 'Vijayapura', 'Yadgir'
  ]),
  ('kerala', 'India', 'Kerala', 'State', 'KL', 10.8505, 76.2711, array[
    'Alappuzha', 'Ernakulam', 'Idukki', 'Kannur', 'Kasaragod', 'Kollam',
    'Kottayam', 'Kozhikode', 'Malappuram', 'Palakkad', 'Pathanamthitta',
    'Thiruvananthapuram', 'Thrissur', 'Wayanad'
  ]),
  ('madhya-pradesh', 'India', 'Madhya Pradesh', 'State', 'MP', 22.9734, 78.6569, array[
    'Agar Malwa', 'Alirajpur', 'Anuppur', 'Ashoknagar', 'Balaghat', 'Barwani',
    'Betul', 'Bhind', 'Bhopal', 'Burhanpur', 'Chhatarpur', 'Chhindwara',
    'Damoh', 'Datia', 'Dewas', 'Dhar', 'Dindori', 'Guna', 'Gwalior',
    'Harda', 'Indore', 'Jabalpur', 'Jhabua', 'Katni', 'Khandwa', 'Khargone',
    'Maihar', 'Mandla', 'Mandsaur', 'Mauganj', 'Morena', 'Narmadapuram',
    'Narsinghpur', 'Neemuch', 'Niwari', 'Pandhurna', 'Panna', 'Raisen',
    'Rajgarh', 'Ratlam', 'Rewa', 'Sagar', 'Satna', 'Sehore', 'Seoni',
    'Shahdol', 'Shajapur', 'Sheopur', 'Shivpuri', 'Sidhi', 'Singrauli',
    'Tikamgarh', 'Ujjain', 'Umaria', 'Vidisha'
  ]),
  ('maharashtra', 'India', 'Maharashtra', 'State', 'MH', 19.7515, 75.7139, array[
    'Ahilyanagar', 'Akola', 'Amravati', 'Beed', 'Bhandara', 'Buldhana',
    'Chandrapur', 'Chhatrapati Sambhajinagar', 'Dharashiv', 'Dhule', 'Gadchiroli',
    'Gondia', 'Hingoli', 'Jalgaon', 'Jalna', 'Kolhapur', 'Latur', 'Mumbai City',
    'Mumbai Suburban', 'Nagpur', 'Nanded', 'Nandurbar', 'Nashik', 'Palghar',
    'Parbhani', 'Pune', 'Raigad', 'Ratnagiri', 'Sangli', 'Satara',
    'Sindhudurg', 'Solapur', 'Thane', 'Wardha', 'Washim', 'Yavatmal'
  ]),
  ('manipur', 'India', 'Manipur', 'State', 'MN', 24.6637, 93.9063, array[
    'Bishnupur', 'Chandel', 'Churachandpur', 'Imphal East', 'Imphal West',
    'Jiribam', 'Kakching', 'Kamjong', 'Kangpokpi', 'Noney', 'Pherzawl',
    'Senapati', 'Tamenglong', 'Tengnoupal', 'Thoubal', 'Ukhrul'
  ]),
  ('meghalaya', 'India', 'Meghalaya', 'State', 'ML', 25.4670, 91.3662, array[
    'East Garo Hills', 'East Jaintia Hills', 'East Khasi Hills', 'Eastern West Khasi Hills',
    'North Garo Hills', 'Ri Bhoi', 'South Garo Hills', 'South West Garo Hills',
    'South West Khasi Hills', 'West Garo Hills', 'West Jaintia Hills', 'West Khasi Hills'
  ]),
  ('mizoram', 'India', 'Mizoram', 'State', 'MZ', 23.1645, 92.9376, array[
    'Aizawl', 'Champhai', 'Hnahthial', 'Khawzawl', 'Kolasib', 'Lawngtlai',
    'Lunglei', 'Mamit', 'Saiha', 'Saitual', 'Serchhip'
  ]),
  ('nagaland', 'India', 'Nagaland', 'State', 'NL', 26.1584, 94.5624, array[
    'Chümoukedima', 'Dimapur', 'Kiphire', 'Kohima', 'Longleng', 'Mokokchung',
    'Mon', 'Niuland', 'Noklak', 'Peren', 'Phek', 'Shamator', 'Tseminyü',
    'Tuensang', 'Wokha', 'Zünheboto'
  ]),
  ('odisha', 'India', 'Odisha', 'State', 'OD', 20.9517, 85.0985, array[
    'Angul', 'Balangir', 'Balasore', 'Bargarh', 'Bhadrak', 'Boudh',
    'Cuttack', 'Deogarh', 'Dhenkanal', 'Gajapati', 'Ganjam', 'Jagatsinghpur',
    'Jajpur', 'Jharsuguda', 'Kalahandi', 'Kandhamal', 'Kendrapara', 'Kendujhar',
    'Khordha', 'Koraput', 'Malkangiri', 'Mayurbhanj', 'Nabarangpur', 'Nayagarh',
    'Nuapada', 'Puri', 'Rayagada', 'Sambalpur', 'Subarnapur', 'Sundargarh'
  ]),
  ('punjab', 'India', 'Punjab', 'State', 'PB', 31.1471, 75.3412, array[
    'Amritsar', 'Barnala', 'Bathinda', 'Faridkot', 'Fatehgarh Sahib', 'Fazilka',
    'Ferozepur', 'Gurdaspur', 'Hoshiarpur', 'Jalandhar', 'Kapurthala', 'Ludhiana',
    'Malerkotla', 'Mansa', 'Moga', 'Pathankot', 'Patiala', 'Rupnagar',
    'Sahibzada Ajit Singh Nagar', 'Sangrur', 'Shaheed Bhagat Singh Nagar',
    'Sri Muktsar Sahib', 'Tarn Taran'
  ]),
  ('rajasthan', 'India', 'Rajasthan', 'State', 'RJ', 27.0238, 74.2179, array[
    'Ajmer', 'Alwar', 'Anupgarh', 'Balotra', 'Banswara', 'Baran', 'Barmer',
    'Beawar', 'Bharatpur', 'Bhilwara', 'Bikaner', 'Bundi', 'Chittorgarh',
    'Churu', 'Dausa', 'Deeg', 'Dholpur', 'Didwana-Kuchaman', 'Dudu', 'Dungarpur',
    'Gangapur City', 'Hanumangarh', 'Jaipur', 'Jaipur Rural', 'Jaisalmer',
    'Jalore', 'Jhalawar', 'Jhunjhunu', 'Jodhpur', 'Jodhpur Rural', 'Karauli',
    'Kekri', 'Khairthal-Tijara', 'Kota', 'Kotputli-Behror', 'Nagaur', 'Neem Ka Thana',
    'Pali', 'Phalodi', 'Pratapgarh', 'Rajsamand', 'Salumbar', 'Sanchore',
    'Sawai Madhopur', 'Shahpura', 'Sikar', 'Sirohi', 'Sri Ganganagar', 'Tonk', 'Udaipur'
  ]),
  ('sikkim', 'India', 'Sikkim', 'State', 'SK', 27.5330, 88.5122, array[
    'Gangtok', 'Gyalshing', 'Mangan', 'Namchi', 'Pakyong', 'Soreng'
  ]),
  ('tamil-nadu', 'India', 'Tamil Nadu', 'State', 'TN', 11.1271, 78.6569, array[
    'Ariyalur', 'Chengalpattu', 'Chennai', 'Coimbatore', 'Cuddalore',
    'Dharmapuri', 'Dindigul', 'Erode', 'Kallakurichi', 'Kanchipuram',
    'Kanniyakumari', 'Karur', 'Krishnagiri', 'Madurai', 'Mayiladuthurai',
    'Nagapattinam', 'Namakkal', 'Nilgiris', 'Perambalur', 'Pudukkottai',
    'Ramanathapuram', 'Ranipet', 'Salem', 'Sivaganga', 'Tenkasi', 'Thanjavur',
    'Theni', 'Thoothukudi', 'Tiruchirappalli', 'Tirunelveli', 'Tirupathur',
    'Tiruppur', 'Tiruvallur', 'Tiruvannamalai', 'Tiruvarur', 'Vellore',
    'Viluppuram', 'Virudhunagar'
  ]),
  ('telangana', 'India', 'Telangana', 'State', 'TS', 18.1124, 79.0193, array[
    'Adilabad', 'Bhadradri Kothagudem', 'Hanumakonda', 'Hyderabad', 'Jagtial',
    'Jangaon', 'Jayashankar Bhupalpally', 'Jogulamba Gadwal', 'Kamareddy',
    'Karimnagar', 'Khammam', 'Kumuram Bheem Asifabad', 'Mahabubabad',
    'Mahabubnagar', 'Mancherial', 'Medak', 'Medchal-Malkajgiri', 'Mulugu',
    'Nagarkurnool', 'Nalgonda', 'Narayanpet', 'Nirmal', 'Nizamabad',
    'Peddapalli', 'Rajanna Sircilla', 'Rangareddy', 'Sangareddy', 'Siddipet',
    'Suryapet', 'Vikarabad', 'Wanaparthy', 'Warangal', 'Yadadri Bhuvanagiri'
  ]),
  ('tripura', 'India', 'Tripura', 'State', 'TR', 23.9408, 91.9882, array[
    'Dhalai', 'Gomati', 'Khowai', 'North Tripura', 'Sepahijala',
    'South Tripura', 'Unakoti', 'West Tripura'
  ]),
  ('uttar-pradesh', 'India', 'Uttar Pradesh', 'State', 'UP', 26.8467, 80.9462, array[
    'Agra', 'Aligarh', 'Ambedkar Nagar', 'Amethi', 'Amroha', 'Auraiya',
    'Ayodhya', 'Azamgarh', 'Baghpat', 'Bahraich', 'Ballia', 'Balrampur',
    'Banda', 'Barabanki', 'Bareilly', 'Basti', 'Bhadohi', 'Bijnor', 'Budaun',
    'Bulandshahr', 'Chandauli', 'Chitrakoot', 'Deoria', 'Etah', 'Etawah',
    'Farrukhabad', 'Fatehpur', 'Firozabad', 'Gautam Buddha Nagar', 'Ghaziabad',
    'Ghazipur', 'Gonda', 'Gorakhpur', 'Hamirpur', 'Hapur', 'Hardoi', 'Hathras',
    'Jalaun', 'Jaunpur', 'Jhansi', 'Kannauj', 'Kanpur Dehat', 'Kanpur Nagar',
    'Kasganj', 'Kaushambi', 'Kheri', 'Kushinagar', 'Lalitpur', 'Lucknow',
    'Maharajganj', 'Mahoba', 'Mainpuri', 'Mathura', 'Mau', 'Meerut', 'Mirzapur',
    'Moradabad', 'Muzaffarnagar', 'Pilibhit', 'Pratapgarh', 'Prayagraj',
    'Raebareli', 'Rampur', 'Saharanpur', 'Sambhal', 'Sant Kabir Nagar',
    'Shahjahanpur', 'Shamli', 'Shravasti', 'Siddharthnagar', 'Sitapur',
    'Sonbhadra', 'Sultanpur', 'Unnao', 'Varanasi'
  ]),
  ('uttarakhand', 'India', 'Uttarakhand', 'State', 'UK', 30.0668, 79.0193, array[
    'Almora', 'Bageshwar', 'Chamoli', 'Champawat', 'Dehradun', 'Haridwar',
    'Nainital', 'Pauri Garhwal', 'Pithoragarh', 'Rudraprayag', 'Tehri Garhwal',
    'Udham Singh Nagar', 'Uttarkashi'
  ]),
  ('west-bengal', 'India', 'West Bengal', 'State', 'WB', 22.9868, 87.8550, array[
    'Alipurduar', 'Bankura', 'Birbhum', 'Cooch Behar', 'Dakshin Dinajpur',
    'Darjeeling', 'Hooghly', 'Howrah', 'Jalpaiguri', 'Jhargram', 'Kalimpong',
    'Kolkata', 'Malda', 'Murshidabad', 'Nadia', 'North 24 Parganas',
    'Paschim Bardhaman', 'Paschim Medinipur', 'Purba Bardhaman', 'Purba Medinipur',
    'Purulia', 'South 24 Parganas', 'Uttar Dinajpur'
  ]),
  ('andaman-and-nicobar-islands', 'India', 'Andaman and Nicobar Islands', 'Union Territory', 'AN', 11.7401, 92.6586, array[
    'Nicobar', 'North and Middle Andaman', 'South Andaman'
  ]),
  ('chandigarh', 'India', 'Chandigarh', 'Union Territory', 'CH', 30.7333, 76.7794, array[
    'Chandigarh'
  ]),
  ('dadra-and-nagar-haveli-and-daman-and-diu', 'India', 'Dadra and Nagar Haveli and Daman and Diu', 'Union Territory', 'DN', 20.3974, 72.8328, array[
    'Dadra and Nagar Haveli', 'Daman', 'Diu'
  ]),
  ('delhi', 'India', 'Delhi', 'Union Territory', 'DL', 28.6139, 77.2090, array[
    'Central Delhi', 'East Delhi', 'New Delhi', 'North Delhi', 'North East Delhi',
    'North West Delhi', 'Shahdara', 'South Delhi', 'South East Delhi',
    'South West Delhi', 'West Delhi'
  ]),
  ('jammu-and-kashmir', 'India', 'Jammu and Kashmir', 'Union Territory', 'JK', 33.7782, 76.5762, array[
    'Anantnag', 'Bandipora', 'Baramulla', 'Budgam', 'Doda', 'Ganderbal',
    'Jammu', 'Kathua', 'Kishtwar', 'Kulgam', 'Kupwara', 'Poonch', 'Pulwama',
    'Rajouri', 'Ramban', 'Reasi', 'Samba', 'Shopian', 'Srinagar', 'Udhampur'
  ]),
  ('ladakh', 'India', 'Ladakh', 'Union Territory', 'LA', 34.1526, 77.5771, array[
    'Kargil', 'Leh'
  ]),
  ('lakshadweep', 'India', 'Lakshadweep', 'Union Territory', 'LD', 10.5667, 72.6417, array[
    'Lakshadweep'
  ]),
  ('puducherry', 'India', 'Puducherry', 'Union Territory', 'PY', 11.9416, 79.8083, array[
    'Karaikal', 'Mahe', 'Puducherry', 'Yanam'
  ])
on conflict (id) do update
  set state_name = excluded.state_name,
      state_type = excluded.state_type,
      state_code = excluded.state_code,
      center_lat = excluded.center_lat,
      center_lng = excluded.center_lng,
      districts = excluded.districts,
      updated_at = now();

-- 3. Server-side geographic validation & normalization helpers
create or replace function public.is_inside_india(p_lat double precision, p_lng double precision)
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select p_lat is not null
    and p_lng is not null
    and p_lat between 6.5 and 37.5
    and p_lng between 68.0 and 97.5;
$$;

create or replace function public.normalize_india_country(p_country text default 'India')
returns text
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  v_clean text := lower(trim(coalesce(p_country, '')));
begin
  if v_clean = '' or v_clean in ('india', 'in', 'bharat', 'republic of india') then
    return 'India';
  end if;
  return null;
end;
$$;

create or replace function public.normalize_india_state(p_state text)
returns text
language plpgsql
stable
set search_path = public, pg_temp
as $$
declare
  v_raw text := lower(regexp_replace(trim(coalesce(p_state, '')), '\s+', ' ', 'g'));
  v_canonical text;
begin
  if v_raw = '' then
    return null;
  end if;

  -- Common aliases / abbreviations
  v_raw := case v_raw
    when 'hp' then 'himachal pradesh'
    when 'nct of delhi' then 'delhi'
    when 'new delhi' then 'delhi'
    when 'dl' then 'delhi'
    when 'orissa' then 'odisha'
    when 'uttaranchal' then 'uttarakhand'
    when 'pondicherry' then 'puducherry'
    when 'j&k' then 'jammu and kashmir'
    when 'j & k' then 'jammu and kashmir'
    when 'jammu & kashmir' then 'jammu and kashmir'
    when 'andaman & nicobar' then 'andaman and nicobar islands'
    when 'andaman & nicobar islands' then 'andaman and nicobar islands'
    when 'a&n islands' then 'andaman and nicobar islands'
    when 'daman and diu' then 'dadra and nagar haveli and daman and diu'
    when 'dadra and nagar haveli' then 'dadra and nagar haveli and daman and diu'
    when 'dadra & nagar haveli and daman & diu' then 'dadra and nagar haveli and daman and diu'
    when 'uk' then 'uttarakhand'
    when 'up' then 'uttar pradesh'
    when 'mp' then 'madhya pradesh'
    when 'ap' then 'andhra pradesh'
    when 'ts' then 'telangana'
    when 'tn' then 'tamil nadu'
    when 'ka' then 'karnataka'
    when 'mh' then 'maharashtra'
    when 'wb' then 'west bengal'
    when 'rj' then 'rajasthan'
    when 'gj' then 'gujarat'
    when 'pb' then 'punjab'
    when 'hr' then 'haryana'
    when 'cg' then 'chhattisgarh'
    when 'jh' then 'jharkhand'
    when 'br' then 'bihar'
    when 'kl' then 'kerala'
    when 'ga' then 'goa'
    when 'ch' then 'chandigarh'
    else v_raw
  end;

  select il.state_name
  into v_canonical
  from public.india_locations il
  where il.is_active = true
    and (lower(il.state_name) = v_raw or lower(il.state_code) = v_raw)
  limit 1;

  return v_canonical;
end;
$$;

-- 4. Dynamic admin location manager RPC (allows adding/updating districts & states dynamically)
create or replace function public.admin_upsert_india_location(
  p_phone text,
  p_session_token text,
  p_state_name text,
  p_state_type text,
  p_state_code text,
  p_center_lat double precision,
  p_center_lng double precision,
  p_districts text[],
  p_is_active boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text := trim(coalesce(p_state_name, ''));
  v_id text := regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g');
  v_type text := case when p_state_type = 'Union Territory' then 'Union Territory' else 'State' end;
  v_code text := upper(left(trim(coalesce(p_state_code, '')), 4));
begin
  if not public.verify_admin_session(p_phone, p_session_token) then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized.');
  end if;

  if length(v_name) < 2 or v_code = '' then
    return jsonb_build_object('ok', false, 'error', 'Valid state name and code required.');
  end if;

  if not public.is_inside_india(p_center_lat, p_center_lng) then
    return jsonb_build_object('ok', false, 'error', 'Coordinates must be inside India.');
  end if;

  v_id := trim(both '-' from v_id);

  insert into public.india_locations (
    id, country, state_name, state_type, state_code, center_lat, center_lng, districts, is_active, updated_at
  ) values (
    v_id, 'India', v_name, v_type, v_code, p_center_lat, p_center_lng, coalesce(p_districts, '{}'::text[]), coalesce(p_is_active, true), now()
  )
  on conflict (id) do update
    set state_name = excluded.state_name,
        state_type = excluded.state_type,
        state_code = excluded.state_code,
        center_lat = excluded.center_lat,
        center_lng = excluded.center_lng,
        districts = excluded.districts,
        is_active = excluded.is_active,
        updated_at = now();

  return jsonb_build_object('ok', true, 'id', v_id, 'stateName', v_name);
end;
$$;

grant execute on function public.admin_upsert_india_location(text, text, text, text, text, double precision, double precision, text[], boolean) to anon, authenticated;
