const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { entryUpload } = require('../config/uploads');
const { education, experience, idDocuments } = require('../controllers/profileController');

const router = express.Router();

const mountProfileSection = (candidatePath, itemPath, handler) => {
  router.get(`/candidates/:candidateId/${candidatePath}`, protect, handler.list);
  router.post(`/candidates/:candidateId/${candidatePath}`, protect, entryUpload, handler.create);
  router.put(`/${itemPath}/:entryId`, protect, entryUpload, handler.update);
  router.delete(`/${itemPath}/:entryId`, protect, handler.remove);
};

mountProfileSection('education', 'education', education);
mountProfileSection('experience', 'experience', experience);
mountProfileSection('id-documents', 'id-documents', idDocuments);

module.exports = router;
