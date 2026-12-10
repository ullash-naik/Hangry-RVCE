# Hangry RVCE 🍔🥗
> **Design Thinking Lab (DTL) — Semester 3, RV College of Engineering (RVCE)**  
> **Alignment:** UN Sustainable Development Goal 3 (Good Health & Well-being)  
> **Theme:** Smart Campus Food Logistics & Queue Management

---

## 📌 Problem Statement & Empathy Insights
At RVCE, meal breaks between lectures and lab sessions typically last 15 to 30 minutes. However, during peak rush hours (12:00 PM – 2:00 PM and 4:30 PM – 5:30 PM), the campus food outlets experience heavy congestion:
- **Campus Survey (171 RVCE Students):**
  - **79% of surveyed students** report skipping meals at least once a week because canteen and mess queues exceed break durations.
  - **18 minutes** average wait time standing in counter lines.
  - **10-minute guarantee** needed for a viable pre-order and pickup system.
- **Consequence:** Missed meals directly impair cognitive focus, academic energy, and student well-being (SDG 3).

**Hangry RVCE** solves this by providing:
1. **Interactive 4-Canteen Menu Board** with authentic menus, real prices, dish photos, macros, and live quantity steppers.
2. **Official Boys' Hostel Mess Menu (November 2026)** with real daily meal schedules and dynamic dish previews.
3. **Smart Pre-Ordering with Custom Pickup Timing** and an enforced minimum 10-minute kitchen preparation buffer.
4. **Real-time crowd intelligence** across all 4 canteens and the hostel mess.
5. **Health Incentive Stamp Program** encouraging nutritious food choices.

---

## 🏪 The 4 Official RVCE Campus Canteens

| Canteen | Name & Location | Timings | Highlights |
|---|---|---|---|
| **Canteen 1** | **Café Mingos** *(Near IT / CS Block)* | 8:00 AM – 6:00 PM | Hot/Cold beverages, Maggi, Momos, Burgers, Sandwiches, Alfredo Pasta, Rolls & Combos |
| **Canteen 2** | **MM Foods** *(Near Chemical Dept)* | 8:30 AM – 5:30 PM | Wok-tossed Fried Rice, Hakka Noodles, Sizzling Manchurians, Ghee Masala Dosas, Pastries |
| **Canteen 3** | **Main Mingos** *(Central Food Court)* | 8:00 AM – 7:00 PM | Full North/South Indian Thalis, Donne & Hyderabadi Biryanis, Dosa varieties, Street Chats, Pizzas |
| **Canteen 4** | **MM Foods** *(Near Library Block)* | 8:30 AM – 5:00 PM | Clay-oven Tandoori naans/rotis, Paneer Tikka, Rajma-Chawal, Maggi, Fresh Rolls, Bakery items |

---

## ✨ Key Features

### 1. Interactive 4-Canteen Menu Board (`#menu`)
- **Segmented Canteen Switcher:** Seamlessly switch between all 4 campus canteens using visual cards showing each canteen's official logo, location, and open/closed status.
- **Canteen Hero Banner:** Displays opening hours, prep buffer guarantees, healthy dish counts, and location info.
- **Category Navigation Bar:** Filter each canteen by authentic menu sections (*Beverages, Chinese, South Indian, Meals & Thalis, Biryanis, Chats, Tandoori, Bakery, etc.*).
- **Search & Dietary Filters:** Instant real-time search by dish or ingredient name, plus *Earns a stamp (Healthy)* and *Top rated* filters.
- **Rich Dish Cards:**
  - Appetizing food photograph for every item.
  - Authentic menu price with ₹5 discount for today's special.
  - Calories (kcal) and protein (g) nutritional breakdown.
  - Interactive quantity stepper (`[-] qty [+]`) right on the card with live cart sync.
  - Click to open Dish Details Modal with student star ratings, reviews, and ingredient list.

### 2. Live Campus Crowd Board (`#crowd`)
- Tracks queue densities and estimated wait times across all 4 campus canteens and the **Cauvery Block Boys Hostel Mess**.
- **Interactive Time Scrubbing:** Click presets (*Breakfast, Short break, Lunch, Snacks, Dinner*) or drag the time slider from 7:00 AM to 10:00 PM to see rush curves and trend indicators (*"filling up"*, *"emptying"*, *"closing soon"*).
- **Crowdsourced Student Reports:** Students standing in line can broadcast 20-minute live updates (*Quiet*, *Busy*, *Packed*).
- **Mess Seat Availability:** Real-time calculation of free seats out of 240 capacity.

### 3. Hostel Mess Menu for the Week (`#mess`)
- Official **November 2026 RVCE Boys Hostel (Cauvery Block)** menu digitized directly from the Mess Committee schedule:
  - **Monday:** Idli & Vada / Rice & Sambar / Onion Pakoda / Chapati & Dal Fry
  - **Tuesday:** Poori Saagu / Bisibelebath / Veg Puff / Chapati & Paneer Butter Masala
  - **Wednesday:** Poha & Sev / Veg Biryani / Samosa / Chapati & Aloo Gobi
  - **Thursday:** Set Dosa / Tomato Bath & Curd Rice / Banana Bajji / Chapati & Mixed Veg Korma
  - **Friday:** Khara Bath & Kesari Bath / South Indian Meals / Mirchi Bajji / Chapati & Palak Paneer
  - **Saturday:** Aloo Paratha / Lemon Rice & Rasam / Veg Cutlet / Chapati & Dal Tadka
  - **Sunday:** Masala Dosa / Veg Pulao & Boondi Raita / Kachori / Chapati & Rajma Masala
- **Interactive Day Switching & Photo Previews:**
  - Clicking any day updates the schedule instantly.
  - Hovering or clicking any meal card (*Breakfast, Lunch, Snacks, Dinner*) immediately crossfades the photo display to match the exact dishes served.
  - Automatic detection of the current serving meal with a *"Serving now"* indicator.

### 4. Custom Pickup Timing with Prep Buffer (`#order` & Cart Dialog)
- **Canteen Header:** Cart displays the active canteen's logo, name, and location for clear counter pickup.
- **Custom Time Picker:** Choose any pickup time today or tomorrow using a native time input or quick 10-minute increment chips.
- **Live 10-Minute Minimum Buffer:** Prevents unrealistic instant orders (e.g., ordering at 9:00 AM strictly blocks 9:01 AM and requires at least 9:10 AM for kitchen prep).
- **Single-Counter Guard:** Enforces single-counter pickup consistency per pre-order for clear kitchen accountability.
- **Digital Receipt Token:** Generates an order token with real-time status tracking (*Placed → Preparing → On the shelf → Collected*).

### 5. Healthy Stamp Loyalty Program (`#stamps`)
- Every healthy dish ordered adds +1 stamp to the student's 5-stamp loyalty card.
- Reaching 5 stamps awards a free item on the next pre-order.

---

## 🏗️ Codebase Architecture

Hangry RVCE is built with **zero-dependency Python (stdlib + SQLite) and vanilla web standards** (HTML5, CSS3, ES6 JavaScript). No `npm install` or `pip install` is required.

```
Hangry-RVCE/
│
├── server.py               # Python HTTP + SQLite backend (auth, OTP reset, order routing)
├── start.bat               # One-click Windows launcher (starts server.py & opens browser)
├── index.html              # Student storefront (crowds, mess, 4-canteen menu, live tracking)
├── login.html              # Student Login, Sign Up & Forgot Password (OTP)
├── canteen-login.html      # Role-protected Canteen Partner Login
├── canteen.html            # Live Kitchen & Order Collection Dashboard (per-canteen isolated)
├── credits.html            # Image attribution
├── favicon.svg             # Hangry SVG favicon
│
├── css/
│   ├── app.css             # Storefront stylesheet
│   └── portal.css          # Login & Canteen Kitchen Dashboard stylesheet
│
├── js/
│   ├── auth.js             # Auth client (isolated student & canteen sessions)
│   ├── data.js             # 285 dishes across 4 canteens, combos, Nov 2026 mess schedule
│   ├── crowd.js            # Rush curves & wait estimation
│   ├── mess.js             # Mess schedule & meal previews
│   ├── cart.js             # Cart, custom pickup timing (10-min buffer) & order submission
│   ├── canteen.js          # Live Kitchen Dashboard polling & status updates
│   └── app.js              # Menu board, filters, reviews & live student order tracking
│
└── assets/
    ├── canteens/           # Official logos for the 4 RVCE canteens
    ├── dishes/             # 285 unique 500x375 WebP dish photographs
    └── ...                 # Design tokens, backgrounds & typography
```

---

## 🚀 How to Run (For Anyone Downloading the ZIP)

> **Prerequisite:** Python 3.9+ installed on Windows, macOS, or Linux (zero external packages needed).

### Method 1: Windows (One-Click)
1. Extract the downloaded ZIP folder.
2. Double-click **`start.bat`**.
3. It will start `server.py` on port `8080` and automatically open `http://127.0.0.1:8080/login.html` (keep the terminal window open while using the site).

### Method 2: macOS / Linux / Terminal
Open a terminal inside the extracted `Hangry-RVCE` folder and run:
```bash
python3 server.py
```
*(On Windows PowerShell/CMD you can also run `python server.py`.)*

Then open in your browser:
- **Student Login / Sign Up:** `http://127.0.0.1:8080/login.html`
- **Student Storefront:** `http://127.0.0.1:8080/index.html`
- **Canteen Staff Portal:** `http://127.0.0.1:8080/canteen-login.html`

---

## 🔐 Demo Accounts (Pre-Seeded Automatically)

`hangry.db` is created automatically on first run with these accounts:

- **Student Demo:** `student_demo` / `Student@2026` *(or create any new student account on `login.html`)*
- **Canteen 1 — Café Mingos:** `mingos_owner` / `Mingos@2026`
- **Canteen 2 — MM Foods (Chem Dept):** `mmchem_owner` / `Mmchem@2026`
- **Canteen 3 — Main Mingos:** `mainmingos_owner` / `Mainmingos@2026`
- **Canteen 4 — MM Foods (Library Block):** `mmlib_owner` / `Mmlib@2026`

---

## 👥 Project Information
- **Course:** Design Thinking Lab (DTL)
- **Institution:** RV College of Engineering (RVCE), Bengaluru
- **Semester:** 3rd Semester
- **Target Audience:** RVCE Students, Faculty, and Hostel Residents
