

## 2. Auth

### `POST /api/auth/login`
**Auth:** Public  
**Body (`application/json`):**
```json
{
  "email": "admin@candidate360.com",
  "password": "******"
}
```

**Response `200 OK`:**
```json
{
  "success": true,
  "token": "<jwt_token>",
  "user": {
    "id": 1,
    "name": "Akash Pandey",
    "email": "admin@candidate360.com",
    "role": "admin"
  }
}
```
**Errors:** `400` (`Email and password are required`), `401` (`Invalid email or password`)

---

## 3. Master Options

### `GET /api/options`
**Auth:** Protected  
**Query:** `page` (default `1`), `limit` (default `50`), `search`, `type` (`COUNTRY` | `TRADE` | `LOCATION`)

**Response `200 OK`:**
```json
{
  "success": true,
  "data": {
    "countries": ["Bahrain", "Kuwait", "Malaysia", "Oman", "Qatar", "Saudi Arabia", "Singapore", "UAE"],
    "trades": ["Carpenter", "Civil Inspector", "Electrician"],
    "locations": ["Chennai", "Delhi", "Hyderabad", "Jaipur", "Kolkata", "Lucknow", "Mumbai", "Patna"]
  },
  "pagination": {
    "page": 1,
    "limit": 50,
    "total": 14,
    "hasMore": false
  }
}
```

### `POST /api/options/add`
**Auth:** Protected  
**Body (`application/json`):**
```json
{
  "type": "LOCATION",
  "name": "Bhopal"
}
```
(`type`: `COUNTRY` | `TRADE` | `LOCATION`)

**Response `201 Created`:**
```json
{
  "success": true
}
```
**Errors:** `400` (`Valid type and name are required`)

---

## 4. Agents

### `GET /api/agents`
**Auth:** Protected  
**Query:** `page` (default `1`), `limit` (default `15`), `search`

**Response `200 OK`:**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "user_id": 1,
      "name": "Ravi Travels",
      "phone": "9876543210",
      "channel_type": "AGENT",
      "photo_url": "/uploads/agents/photo_1733650000000_a1b2c3d4.jpg",
      "created_at": "2026-12-08 10:00:00",
      "update_at": "2026-12-08 10:00:00",
      "delete_at": null,
      "candidate_count": 12,
      "selected_count": 4
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 15,
    "total": 1,
    "hasMore": false
  }
}
```

### `POST /api/agents`
**Auth:** Protected  
**Body (`multipart/form-data`):**
- `name` (required), `phone` (required), `channel_type` (`AGENT` | `SOCIAL_MEDIA` | `DIRECT`), `photo` (file)

**Response `201 Created`:**
```json
{
  "success": true,
  "message": "Agent created successfully",
  "data": {
    "id": 1,
    "user_id": 1,
    "name": "Ravi Travels",
    "phone": "9876543210",
    "channel_type": "AGENT",
    "photo_url": "/uploads/agents/photo_1733650000000_a1b2c3d4.jpg",
    "created_at": "2026-12-08 10:00:00",
    "update_at": "2026-12-08 10:00:00",
    "delete_at": null
  }
}
```
**Errors:** `400` (`Agent name and phone are required`)

### `PUT /api/agents/update/:id`
**Auth:** Protected  
**Body (`multipart/form-data`):** `name`, `phone`, `channel_type`, `photo` (file)

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Agent updated successfully",
  "data": {
    "id": 1,
    "user_id": 1,
    "name": "Ravi Travels",
    "phone": "9876543210",
    "channel_type": "AGENT",
    "photo_url": "/uploads/agents/photo_1733650000000_a1b2c3d4.jpg",
    "created_at": "2026-12-08 10:00:00",
    "update_at": "2026-12-08 10:05:00",
    "delete_at": null
  }
}
```
**Errors:** `400` (`Agent name and phone are required`), `404` (`Agent not found`)

### `DELETE /api/agents/delete/:id`
**Auth:** Protected

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Agent deleted successfully",
  "id": 1
}
```
**Errors:** `404` (`Agent not found`)

---

## 5. Companies

### `GET /api/companies`
**Auth:** Protected  
**Query:** `page` (default `1`), `limit` (default `15`), `search`

**Response `200 OK`:**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "user_id": 1,
      "name": "Al Futtaim Contracting",
      "code": "AFC",
      "country": "UAE",
      "is_active": 1,
      "created_at": "2026-12-08 10:00:00",
      "update_at": "2026-12-08 10:00:00",
      "delete_at": null,
      "drive_count": 3,
      "selected_count": 8
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 15,
    "total": 1,
    "hasMore": false
  }
}
```

### `POST /api/companies/add`
**Auth:** Protected  
**Body (`application/json`):**
```json
{
  "name": "Al Futtaim Contracting",
  "code": "afc",
  "country": "UAE"
}
```

**Response `201 Created`:**
```json
{
  "success": true,
  "message": "Company created successfully",
  "data": {
    "id": 1,
    "user_id": 1,
    "name": "Al Futtaim Contracting",
    "code": "AFC",
    "country": "UAE",
    "is_active": 1,
    "created_at": "2026-12-08 10:00:00",
    "update_at": "2026-12-08 10:00:00",
    "delete_at": null
  }
}
```
**Errors:** `400` (`Company name is required`)

### `PUT /api/companies/update/:id`
**Auth:** Protected  
**Body (`application/json`):** `{ "name": "...", "code": "...", "country": "..." }`

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Company updated successfully",
  "data": {
    "id": 1,
    "user_id": 1,
    "name": "Al Futtaim Contracting",
    "code": "AFC",
    "country": "UAE",
    "is_active": 1,
    "created_at": "2026-12-08 10:00:00",
    "update_at": "2026-12-08 10:05:00",
    "delete_at": null
  }
}
```
**Errors:** `400` (`Company name is required`), `404` (`Company not found`)

### `DELETE /api/companies/delete/:id`
**Auth:** Protected

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Company deleted successfully",
  "id": 1
}
```
**Errors:** `404` (`Company not found`)

---

## 6. Candidates

### `GET /api/candidates`
**Auth:** Protected  
**Query:** `page` (default `1`), `limit` (default `15`), `search`, `status` (`ALL` | `NEW` | `INTERVIEWING` | `SELECTED` | `REJECTED` | `DEPLOYED`)

**Response `200 OK`:**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "user_id": 1,
      "candidate_code": "C360-0001",
      "full_name": "Rahul Sharma",
      "phone": "9876543210",
      "email": "rahul@example.com",
      "gender": "Male",
      "date_of_birth": "1995-05-12",
      "target_country": "UAE",
      "profession_applied": "Electrician",
      "source_type": "AGENT",
      "agent_id": 1,
      "candidate_photo_url": "/uploads/photos/candidate_photo_123.jpg",
      "consent_video_url": "/uploads/videos/consent_video_123.mp4",
      "cv_url": "/uploads/documents/cv_document_123.pdf",
      "current_status": "NEW",
      "created_at": "2026-12-08 10:00:00",
      "update_at": "2026-12-08 10:00:00",
      "delete_at": null,
      "agent_name": "Ravi Travels",
      "agent_channel": "AGENT"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 15,
    "total": 1,
    "hasMore": false
  }
}
```

### `GET /api/candidates/profile/:id`
**Auth:** Protected

**Response `200 OK`:**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "user_id": 1,
    "candidate_code": "C360-0001",
    "full_name": "Rahul Sharma",
    "phone": "9876543210",
    "email": "rahul@example.com",
    "gender": "Male",
    "date_of_birth": "1995-05-12",
    "target_country": "UAE",
    "profession_applied": "Electrician",
    "source_type": "AGENT",
    "agent_id": 1,
    "candidate_photo_url": "/uploads/photos/candidate_photo_123.jpg",
    "consent_video_url": null,
    "cv_url": null,
    "current_status": "NEW",
    "created_at": "2026-12-08 10:00:00",
    "update_at": "2026-12-08 10:00:00",
    "delete_at": null,
    "agent_name": "Ravi Travels",
    "documents": {
      "id": 1,
      "candidate_id": 1,
      "passport_number": "Z1234567",
      "passport_category": "ECNR",
      "surname": "SHARMA",
      "given_names": "RAHUL",
      "nationality": "IND",
      "date_of_birth": "1995-05-12",
      "sex": "M",
      "place_of_birth": "DELHI",
      "date_of_issue": "2021-01-10",
      "passport_expiry": "2031-01-09",
      "place_of_issue": "DELHI",
      "file_number": "DL12345",
      "father_name": "SURESH SHARMA",
      "mother_name": "SUNITA SHARMA",
      "address": "New Delhi",
      "front_image_url": "/uploads/passports/front_image_123.jpg",
      "back_image_url": "/uploads/passports/back_image_123.jpg",
      "passport_pdf_url": "/uploads/passports/passport_1_123.pdf",
      "update_at": "2026-12-08 10:00:00",
      "delete_at": null
    }
  }
}
```
**Errors:** `404` (`Candidate not found`)

### `POST /api/candidates/add`
**Auth:** Protected  
**Body (`multipart/form-data`):**
- Fields: `full_name` (or `given_names` + `surname`), `phone` (required), `email`, `gender`, `date_of_birth`, `target_country`, `profession_applied`, `source_type`, `agent_id`, `passport_number`, `passport_category` (`ECR` | `ECNR`), `surname`, `given_names`, `nationality`, `sex`, `place_of_birth`, `date_of_issue`, `passport_expiry`, `place_of_issue`, `file_number`, `father_name`, `mother_name`, `address`
- Files: `candidate_photo`, `consent_video`, `cv_document`, `front_image`, `back_image`, `passport_pdf`, `aadhaar_image`, `pan_image`, `license_image`

**Response `201 Created`:**
```json
{
  "success": true,
  "message": "Candidate created",
  "data": { "...candidate profile with documents object..." }
}
```
**Errors:** `400` (`Name and phone number are required`), `409` (`Passport <no> is already registered for <name>`)

### `PUT /api/candidates/update/:id`
**Auth:** Protected  
**Body (`multipart/form-data`):** Same candidate/passport fields & files as `POST /api/candidates/add`

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Profile updated",
  "data": { "...updated candidate profile with documents object..." }
}
```
**Errors:** `403` (`Candidate is marked as deployed. Profile and documents are locked.`), `404` (`Candidate not found`)

### `DELETE /api/candidates/delete/:id`
**Auth:** Protected

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Candidate deleted successfully",
  "id": 1
}
```
**Errors:** `404` (`Candidate not found`)

---

## 7. Candidate Profile Sections (Education, Experience, ID Documents)

### Education

- `GET /api/candidates/:candidateId/education` (Query: `page` default `1`, `limit` default `15`, `search`) -> `200 OK`: `{ "success": true, "data": [ ... ], "pagination": { "page": 1, "limit": 15, "total": 1, "hasMore": false } }`
- `POST /api/candidates/:candidateId/education` (`multipart/form-data`: `level` required [`10TH` | `12TH` | `ITI` | `DIPLOMA` | `UG` | `PG` | `OTHER`], `course`, `document` file) -> `201 Created`:
  ```json
  {
    "success": true,
    "data": {
      "id": 1,
      "candidate_id": 1,
      "level": "ITI",
      "course": "Electrician",
      "document_url": "/uploads/documents/document_123.pdf",
      "created_at": "2026-12-08 10:00:00",
      "update_at": "2026-12-08 10:00:00",
      "delete_at": null
    }
  }
  ```
- `PUT /api/education/:entryId` (`multipart/form-data`) -> `200 OK`: `{ "success": true, "data": { ... } }`
- `DELETE /api/education/:entryId` -> `200 OK`: `{ "success": true }`

### Experience

- `GET /api/candidates/:candidateId/experience` (Query: `page` default `1`, `limit` default `15`, `search`) -> `200 OK`: `{ "success": true, "data": [ ... ], "pagination": { "page": 1, "limit": 15, "total": 1, "hasMore": false } }`
- `POST /api/candidates/:candidateId/experience` (`multipart/form-data`: `job_title` required, `country`, `experience_years`, `experience_months`, `document` file) -> `201 Created`:
  ```json
  {
    "success": true,
    "data": {
      "id": 1,
      "candidate_id": 1,
      "job_title": "Industrial Electrician",
      "country": "India",
      "experience_years": 3,
      "experience_months": 6,
      "document_url": "/uploads/documents/document_123.pdf",
      "created_at": "2026-12-08 10:00:00",
      "update_at": "2026-12-08 10:00:00",
      "delete_at": null
    }
  }
  ```
- `PUT /api/experience/:entryId` (`multipart/form-data`) -> `200 OK`: `{ "success": true, "data": { ... } }`
- `DELETE /api/experience/:entryId` -> `200 OK`: `{ "success": true }`

### ID Documents

- `GET /api/candidates/:candidateId/id-documents` (Query: `page` default `1`, `limit` default `15`, `search`) -> `200 OK`: `{ "success": true, "data": [ ... ], "pagination": { "page": 1, "limit": 15, "total": 1, "hasMore": false } }`
- `POST /api/candidates/:candidateId/id-documents` (`multipart/form-data`: `doc_type` required [`AADHAAR` | `PAN` | `DRIVING_LICENSE` | `VOTER_ID` | `OTHER`], `doc_number`, `license_category`, `issue_date`, `expiry_date`, `issuing_authority`, `document` file, `document_back` file) -> `201 Created`:
  ```json
  {
    "success": true,
    "data": {
      "id": 1,
      "candidate_id": 1,
      "doc_type": "AADHAAR",
      "doc_number": "123456789012",
      "license_category": null,
      "issue_date": null,
      "expiry_date": null,
      "issuing_authority": "UIDAI",
      "document_url": "/uploads/documents/document_123.jpg",
      "document_back_url": "/uploads/documents/document_back_123.jpg",
      "created_at": "2026-12-08 10:00:00",
      "update_at": "2026-12-08 10:00:00",
      "delete_at": null
    }
  }
  ```
- `PUT /api/id-documents/:entryId` (`multipart/form-data`) -> `200 OK`: `{ "success": true, "data": { ... } }`
- `DELETE /api/id-documents/:entryId` -> `200 OK`: `{ "success": true }`

**Profile Section Errors:** `400` (`Required: <fields>`), `403` (`Candidate is marked as deployed. Profile and documents are locked.`), `404` (`Candidate not found` | `Entry not found`)

---

## 8. Interviews

### `GET /api/interviews`
**Auth:** Protected  
**Query:** `page` (default `1`), `limit` (default `15`), `search`

**Response `200 OK`:**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "user_id": 1,
      "company_id": 1,
      "country": "UAE",
      "interview_date": "2026-12-15",
      "title": "Client Interview Round",
      "created_at": "2026-12-08 10:00:00",
      "update_at": "2026-12-08 10:00:00",
      "delete_at": null,
      "company_name": "Al Futtaim Contracting",
      "company_code": "AFC",
      "total_candidates": 10,
      "selected_count": 4,
      "slots": [
        {
          "id": 1,
          "interview_id": 1,
          "location": "Delhi",
          "interview_date": "2026-12-15",
          "candidate_count": 10
        }
      ]
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 15,
    "total": 1,
    "hasMore": false
  }
}
```

### `GET /api/interviews/:id`
**Auth:** Protected

**Response `200 OK`:**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "user_id": 1,
    "company_id": 1,
    "country": "UAE",
    "interview_date": "2026-12-15",
    "title": "Client Interview Round",
    "company_name": "Al Futtaim Contracting",
    "company_code": "AFC",
    "slots": [
      { "id": 1, "interview_id": 1, "location": "Delhi", "interview_date": "2026-12-15", "candidate_count": 1 }
    ],
    "attempts": [
      {
        "id": 1,
        "interview_id": 1,
        "candidate_id": 1,
        "slot_id": 1,
        "attempt_number": 1,
        "status": "PENDING",
        "offer_accepted": 0,
        "remarks": null,
        "full_name": "Rahul Sharma",
        "candidate_code": "C360-0001",
        "phone": "9876543210",
        "profession_applied": "Electrician",
        "candidate_photo_url": "/uploads/photos/candidate_photo_123.jpg",
        "slot_location": "Delhi",
        "slot_date": "2026-12-15"
      }
    ]
  }
}
```
**Errors:** `404` (`Interview drive not found`)

### `POST /api/interviews`
**Auth:** Protected  
**Body (`application/json`):**
```json
{
  "company_id": 1,
  "country": "UAE",
  "title": "Technical Trade Test",
  "slots": [
    { "location": "Delhi", "interview_date": "2026-12-15" },
    { "location": "Mumbai", "interview_date": "2026-12-16" }
  ]
}
```

**Response `201 Created`:**
```json
{
  "success": true,
  "message": "Interview scheduled successfully",
  "data": { "...interview drive summary with slots..." }
}
```
**Errors:** `400` (`Company, country and at least one location/date are required` | `Every row needs a location and a valid date` | `Only one interview can happen per day...` | `Invalid country` | `Select locations from the list`), `409` (`An interview is already scheduled on ...`)

### `POST /api/interviews/:id/candidates`
**Auth:** Protected  
**Body (`application/json`):**
```json
{
  "candidate_ids": [1, 2],
  "slot_id": 1
}
```

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Candidates assigned to interview",
  "assigned": 2
}
```
**Errors:** `400` (`Slot does not belong to this interview`), `404` (`Interview not found`)

### `PUT /api/interviews/attempts/:attemptId`
**Auth:** Protected  
**Body (`application/json`):**
```json
{
  "status": "SELECTED",
  "remarks": "Passed trade test",
  "offer_accepted": true
}
```
(`status`: `PENDING` | `SELECTED` | `REJECTED` | `ABSENT`)

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Interview result updated",
  "data": {
    "id": 1,
    "interview_id": 1,
    "candidate_id": 1,
    "slot_id": 1,
    "attempt_number": 1,
    "status": "SELECTED",
    "offer_accepted": 1,
    "remarks": "Passed trade test",
    "interview_title": "Technical Trade Test",
    "country": "UAE",
    "company_name": "Al Futtaim Contracting",
    "slot_location": "Delhi",
    "interview_date": "2026-12-15"
  }
}
```
**Errors:** `400` (`Remarks are required when the offer is marked as not accepted`), `404` (`Interview attempt record not found`)

### `GET /api/candidates/:candidateId/interviews`
**Auth:** Protected  
**Query:** `page` (default `1`), `limit` (default `15`), `search`

**Response `200 OK`:**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "interview_id": 1,
      "candidate_id": 1,
      "status": "SELECTED",
      "offer_accepted": 1,
      "remarks": "Passed trade test",
      "interview_title": "Technical Trade Test",
      "country": "UAE",
      "company_name": "Al Futtaim Contracting",
      "company_code": "AFC",
      "slot_location": "Delhi",
      "interview_date": "2026-12-15"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 15,
    "total": 1,
    "hasMore": false
  }
}
```

### `DELETE /api/interviews/:id`
**Auth:** Protected

**Response `200 OK`:**
```json
{
  "success": true,
  "id": 1
}
```
**Errors:** `404` (`Interview not found`)

---

## 9. Hirings & Deployment

### `GET /api/candidates/:candidateId/hirings`
**Auth:** Protected  
**Query:** `page` (default `1`), `limit` (default `15`), `search`

**Response `200 OK`:**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "candidate_id": 1,
      "interview_attempt_id": 1,
      "hiring_date": "2026-12-20",
      "currency": "AED",
      "monthly_salary": "1800.00",
      "food_allowance": "300.00",
      "accommodation_allowance": "0.00",
      "transport_allowance": "0.00",
      "duty_hours": "8 Hours",
      "gamca_status": "FIT",
      "gamca_url": "/uploads/hiring/gamca_doc_123.pdf",
      "interview_form_url": null,
      "consent_video_url": null,
      "offer_letter_url": "/uploads/hiring/offer_letter_123.pdf",
      "pcc_url": null,
      "visa_url": "/uploads/hiring/visa_doc_123.pdf",
      "ticket_url": null,
      "remarks": null,
      "attempt_number": 1,
      "interview_title": "Technical Trade Test",
      "deployment_country": "UAE",
      "interview_date": "2026-12-15",
      "company_name": "Al Futtaim Contracting",
      "company_code": "AFC"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 15,
    "total": 1,
    "hasMore": false
  }
}
```
**Errors:** `404` (`Candidate not found`)

### `POST /api/candidates/:candidateId/hirings`
**Auth:** Protected  
**Body (`multipart/form-data`):**
- Fields: `interview_attempt_id` (required), `hiring_date` (required), `currency`, `monthly_salary`, `food_allowance`, `accommodation_allowance`, `transport_allowance`, `duty_hours`, `gamca_status` (`PENDING` | `FIT` | `UNFIT`), `remarks`, `mark_deployed`
- Files: `consent_video`, `gamca_doc`, `interview_form`, `offer_letter`, `pcc_doc`, `visa_doc`, `ticket_doc`

**Response `201 Created`:**
```json
{
  "success": true,
  "message": "Hiring & deployment record saved",
  "data": { "...hiring record..." }
}
```
**Errors:** `400` (`Selected interview round and hiring date are required`), `404` (`Interview attempt record not found`)

### `PUT /api/hirings/:hiringId`
**Auth:** Protected  
**Body (`multipart/form-data`):** Same fields/files as `POST /api/candidates/:candidateId/hirings` (excluding `interview_attempt_id`)

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Hiring record updated",
  "data": { "...updated hiring record..." }
}
```
**Errors:** `404` (`Hiring record not found`)

---

## 10. Dashboard, Notifications & Search

### `GET /api/dashboard/stats`
**Auth:** Protected

**Response `200 OK`:**
```json
{
  "success": true,
  "data": {
    "counts": {
      "total_candidates": 25,
      "new": 5,
      "interviewing": 8,
      "selected": 6,
      "rejected": 2,
      "deployed": 4,
      "agents": 3,
      "companies": 4,
      "interviews": 5
    },
    "country_breakdown": [{ "target_country": "UAE", "count": 12 }],
    "recent_candidates": [],
    "monthly": [{ "month": "2026-12", "label": "Dec", "count": 10 }],
    "this_month": 10,
    "last_month": 8,
    "sources": [{ "source_type": "AGENT", "count": 15 }],
    "professions": [{ "name": "Electrician", "count": 7 }],
    "top_agents": [],
    "top_companies": [],
    "upcoming_interviews": [],
    "locations": [
      {
        "location": "Delhi",
        "days": 2,
        "candidates": 10,
        "selected": 4,
        "rejected": 2,
        "absent": 1,
        "pending": 3,
        "selection_rate": 57
      }
    ],
    "interview_outcomes": {
      "pending": 3,
      "selected": 4,
      "rejected": 2,
      "absent": 1,
      "total": 10,
      "selection_rate": 57
    },
    "hiring": {
      "total": 6,
      "gamca_pending": 2,
      "gamca_fit": 4,
      "gamca_unfit": 0,
      "offer": 5,
      "visa": 4,
      "ticket": 4
    },
    "compliance": {
      "expired_passports": 1,
      "expiring_passports": 2,
      "missing_consent": 4,
      "missing_passport": 1
    },
    "expiring_passports": []
  }
}
```

### `GET /api/notifications`
**Auth:** Protected  
**Query:** `page` (default `1`), `limit` (default `15`), `search`

**Response `200 OK`:**
```json
{
  "success": true,
  "data": [
    {
      "id": "pp-1",
      "type": "PASSPORT_EXPIRED",
      "severity": "high",
      "icon": "alert-circle",
      "color": "#DC2626",
      "title": "Rahul Sharma: passport expired",
      "subtitle": "C360-0001 • Z1234567",
      "tag": "5 days ago",
      "entity": { "type": "candidate", "id": 1 }
    }
  ],
  "summary": { "high": 1, "medium": 0, "info": 0 },
  "total_unread": 1,
  "pagination": {
    "page": 1,
    "limit": 15,
    "total": 1,
    "hasMore": false
  }
}
```

### `GET /api/search`
**Auth:** Protected  
**Query:** `q` (min 2 chars; returns empty arrays if `< 2`)

**Response `200 OK`:**
```json
{
  "success": true,
  "data": {
    "candidates": [],
    "agents": [],
    "companies": [],
    "interviews": []
  }
}
```

---

## 11. Detail Views

### `GET /api/view/candidate/:id`
**Auth:** Protected

**Response `200 OK`:**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "full_name": "Rahul Sharma",
    "agent_name": "Ravi Travels",
    "agent_phone": "9876543210",
    "agent_photo_url": null,
    "documents": {},
    "education": [],
    "experience": [],
    "id_documents": [],
    "interviews": [],
    "hirings": []
  }
}
```
**Errors:** `404` (`Candidate not found`)

### `GET /api/view/agent/:id`
**Auth:** Protected

**Response `200 OK`:**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "name": "Ravi Travels",
    "stats": { "total": 12, "new": 4, "selected": 5 },
    "candidates": []
  }
}
```
**Errors:** `404` (`Agent not found`)

### `GET /api/view/company/:id`
**Auth:** Protected

**Response `200 OK`:**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "name": "Al Futtaim Contracting",
    "drive_count": 3,
    "stats": { "total": 10, "selected": 4 },
    "interviews": [],
    "selected_candidates": []
  }
}
```
**Errors:** `404` (`Company not found`)

### `GET /api/view/interview/:id`
**Auth:** Protected

**Response `200 OK`:**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "company_id": 1,
    "title": "Client Interview Round",
    "country": "UAE",
    "interview_date": "2026-12-15",
    "days_left": 7,
    "company_name": "Al Futtaim Contracting",
    "company_code": "AFC",
    "stats": { "total": 10, "pending": 3, "selected": 4, "rejected": 2, "absent": 1 },
    "attempts": []
  }
}
```
**Errors:** `404` (`Interview drive not found`)

---

## 12. Document Bundle

### `GET /api/candidates/:id/bundle`
**Auth:** Protected  
**Query:** `page` (default `1`), `limit` (default `15`), `search`

**Response `200 OK`:**
```json
{
  "success": true,
  "data": [
    {
      "key": "profile_photo",
      "group": "Profile",
      "label": "Profile photo",
      "url": "/uploads/photos/candidate_photo_123.jpg",
      "type": "image"
    },
    {
      "key": "passport_front",
      "group": "Passport",
      "label": "Passport front page",
      "url": "/uploads/passports/front_image_123.jpg",
      "type": "image"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 15,
    "total": 2,
    "hasMore": false
  }
}
```
**Errors:** `404` (`Candidate not found`)

### `POST /api/candidates/:id/bundle/pdf`
**Auth:** Protected  
**Body (`application/json`):**
```json
{
  "keys": ["profile_photo", "passport_front", "passport_back"]
}
```

**Response `200 OK`:**
```json
{
  "success": true,
  "url": "/uploads/passports/bundle_1_1733650000000.pdf",
  "pages": 2,
  "skipped": []
}
```
**Errors:** `400` (`Select at least one document` | `Selected documents were not found`), `404` (`Candidate not found`), `422` (`None of the selected files could be read`)
