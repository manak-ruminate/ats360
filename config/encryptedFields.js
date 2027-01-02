/**
 * Central map of Sequelize model attributes encrypted at rest in MySQL.
 * Modes:
 *  - 'deterministic'       : AES-256-GCM with HMAC-derived IV (exact-match SQL lookup supported)
 *  - 'deterministic_ci'    : Deterministic after trim().toLowerCase() (emails)
 *  - 'deterministic_upper' : Deterministic after trim().toUpperCase() (passport numbers)
 *  - 'random'              : AES-256-GCM with random 96-bit IV (highest semantic security)
 *  - 'json'                : JSON-serialized value encrypted with random 96-bit IV
 */
const ENCRYPTED_MODEL_FIELDS = {
  User: {
    name: 'deterministic',
    email: 'deterministic_ci',
  },
  Agent: {
    name: 'deterministic',
    phone: 'deterministic',
    photo_url: 'random',
  },
  Company: {
    name: 'deterministic',
    code: 'deterministic',
  },
  Candidate: {
    candidate_code: 'deterministic',
    full_name: 'deterministic',
    phone: 'deterministic',
    email: 'deterministic_ci',
    marital_status: 'deterministic',
    spouse_name: 'deterministic',
    religion: 'deterministic',
    language: 'deterministic',
    candidate_photo_url: 'random',
    consent_video_url: 'random',
    cv_url: 'random',
    emergency_contacts: 'json',
  },
  CandidateDocument: {
    passport_number: 'deterministic_upper',
    surname: 'deterministic',
    given_names: 'deterministic',
    place_of_birth: 'random',
    place_of_issue: 'random',
    file_number: 'deterministic',
    father_name: 'deterministic',
    mother_name: 'deterministic',
    address: 'random',
    aadhaar_number: 'deterministic',
    driving_license_no: 'deterministic',
    front_image_url: 'random',
    back_image_url: 'random',
    passport_pdf_url: 'random',
    aadhaar_image_url: 'random',
    license_image_url: 'random',
  },
  CandidateEducation: {
    university: 'deterministic',
    document_url: 'random',
  },
  CandidateExperience: {
    document_url: 'random',
  },
  CandidateIdDocument: {
    doc_number: 'deterministic',
    issuing_authority: 'random',
    document_url: 'random',
    document_back_url: 'random',
  },
  CandidateHiring: {
    gamca_url: 'random',
    interview_form_url: 'random',
    consent_video_url: 'random',
    offer_letter_url: 'random',
    pcc_url: 'random',
    visa_url: 'random',
    ticket_url: 'random',
    stamped_visa: 'random',
    immigration_clearance: 'random',
    siged_affidavit: 'random',
    signed_undertaking: 'random',
    signed_undertaking_eng_hindi: 'random',
    remarks: 'random',
  },
  CandidateInterviewAttempt: {
    remarks: 'random',
  },
  Device: {
    device_id: 'deterministic',
    imel_code: 'deterministic',
    device_name: 'deterministic',
    fcm_token: 'deterministic',
  },
  LogInfo: {
    empCode: 'deterministic',
    ip: 'deterministic',
  },
};

module.exports = { ENCRYPTED_MODEL_FIELDS };
