const express = require('express');
const { protect } = require('../../middleware/authMiddleware');
const { entryUpload } = require('../../config/uploads');
const { education, experience, idDocuments, createBulkProfile } = require('../../controllers/admin/profileController');

const router = express.Router();

const mountProfileSection = (candidatePath, itemPath, handler) => {
  router.post(`/candidates/${candidatePath}`, protect, entryUpload, handler.create);
  router.post(`/candidates/${candidatePath}/bulk`, protect, entryUpload, handler.createBulk);
  router.put(`/${itemPath}/update`, protect, entryUpload, handler.update);
  router.put(`/${itemPath}`, protect, entryUpload, handler.update);
  router.get(`/candidates/:candidateId/${candidatePath}`, protect, handler.list);
  router.post(`/candidates/:candidateId/${candidatePath}`, protect, entryUpload, handler.create);
  router.post(`/candidates/:candidateId/${candidatePath}/bulk`, protect, entryUpload, handler.createBulk);
  router.put(`/${itemPath}/:entryId`, protect, entryUpload, handler.update);
  router.delete(`/${itemPath}/:entryId`, protect, handler.remove);
};

router.post('/candidates/bulk', protect, entryUpload, createBulkProfile);
mountProfileSection('education', 'education', education);
mountProfileSection('experience', 'experience', experience);
mountProfileSection('id-documents', 'id-documents', idDocuments);
router.post('/candidates/:candidateId/bulk', protect, entryUpload, createBulkProfile);

module.exports = router;
