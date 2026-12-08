'use strict';

const TABLE_INDEXES = {
  users: [
    { name: 'idx_users_email_delete', fields: ['email', 'delete_at'] },
  ],
  agents: [
    { name: 'idx_agents_user_delete', fields: ['user_id', 'delete_at'] },
    { name: 'idx_agents_user_name', fields: ['user_id', 'name'] },
    { name: 'idx_agents_phone', fields: ['phone'] },
  ],
  companies: [
    { name: 'idx_companies_user_active_delete', fields: ['user_id', 'is_active', 'delete_at'] },
    { name: 'idx_companies_name', fields: ['name'] },
    { name: 'idx_companies_code', fields: ['code'] },
  ],
  candidates: [
    { name: 'idx_candidates_user_delete', fields: ['user_id', 'delete_at'] },
    { name: 'idx_candidates_user_status_delete', fields: ['user_id', 'current_status', 'delete_at'] },
    { name: 'idx_candidates_agent_delete', fields: ['agent_id', 'delete_at'] },
    { name: 'idx_candidates_user_country_created', fields: ['user_id', 'target_country', 'created_at'] },
    { name: 'idx_candidates_phone', fields: ['phone'] },
    { name: 'idx_candidates_full_name', fields: ['full_name'] },
  ],
  candidate_documents: [
    { name: 'idx_cand_docs_passport_number', fields: ['passport_number'] },
    { name: 'idx_cand_docs_passport_expiry', fields: ['passport_expiry'] },
    { name: 'idx_cand_docs_delete_at', fields: ['delete_at'] },
  ],
  candidate_education: [
    { name: 'idx_cand_edu_candidate_delete', fields: ['candidate_id', 'delete_at'] },
    { name: 'idx_cand_edu_course', fields: ['course'] },
  ],
  candidate_experiences: [
    { name: 'idx_cand_exp_candidate_delete', fields: ['candidate_id', 'delete_at'] },
    { name: 'idx_cand_exp_job_title', fields: ['job_title'] },
  ],
  candidate_id_documents: [
    { name: 'idx_cand_id_docs_candidate_delete', fields: ['candidate_id', 'delete_at'] },
    { name: 'idx_cand_id_docs_doc_number', fields: ['doc_number'] },
  ],
  interviews: [
    { name: 'idx_interviews_user_delete_date', fields: ['user_id', 'delete_at', 'interview_date'] },
    { name: 'idx_interviews_company_user_delete', fields: ['company_id', 'user_id', 'delete_at'] },
    { name: 'idx_interviews_country', fields: ['country'] },
  ],
  interview_slots: [
    { name: 'idx_slots_interview_delete_date', fields: ['interview_id', 'delete_at', 'interview_date'] },
    { name: 'idx_slots_user_location_delete', fields: ['user_id', 'location', 'delete_at'] },
  ],
  candidate_interview_attempts: [
    { name: 'idx_attempts_interview_status_delete', fields: ['interview_id', 'status', 'delete_at'] },
    { name: 'idx_attempts_slot_delete', fields: ['slot_id', 'delete_at'] },
    { name: 'idx_attempts_candidate_delete', fields: ['candidate_id', 'delete_at'] },
  ],
  candidate_hirings: [
    { name: 'idx_hirings_candidate_delete_date', fields: ['candidate_id', 'delete_at', 'hiring_date'] },
    { name: 'idx_hirings_attempt_delete', fields: ['interview_attempt_id', 'delete_at'] },
    { name: 'idx_hirings_gamca_delete', fields: ['gamca_status', 'delete_at'] },
  ],
  master_options: [
    { name: 'idx_master_options_active_delete', fields: ['is_active', 'delete_at', 'type', 'name'] },
  ],
};

module.exports = {
  async up(queryInterface) {
    for (const [table, indexes] of Object.entries(TABLE_INDEXES)) {
      const existing = await queryInterface.showIndex(table);
      const existingNames = new Set(existing.map(idx => idx.name));

      for (const idx of indexes) {
        if (!existingNames.has(idx.name)) {
          await queryInterface.addIndex(table, idx.fields, { name: idx.name });
        }
      }
    }
  },

  async down(queryInterface) {
    for (const [table, indexes] of Object.entries(TABLE_INDEXES).reverse()) {
      const existing = await queryInterface.showIndex(table);
      const existingNames = new Set(existing.map(idx => idx.name));

      for (const idx of [...indexes].reverse()) {
        if (existingNames.has(idx.name)) {
          await queryInterface.removeIndex(table, idx.name);
        }
      }
    }
  },
};
