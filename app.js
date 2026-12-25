const express = require('express');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { env } = require('./config/env');
const apiRoutes = require('./routes');
const { notFoundHandler, errorHandler } = require('./middleware/errorMiddleware');

const app = express();

app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(cors({ origin: env.corsOrigin }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan(env.isProduction ? 'combined' : 'dev'));
app.use((req, _res, next) => {
  const qIndex = req.url.indexOf('?');
  const pathPart = qIndex === -1 ? req.url : req.url.slice(0, qIndex);
  if (pathPart.includes('//')) {
    const queryPart = qIndex === -1 ? '' : req.url.slice(qIndex);
    req.url = `${pathPart.replace(/\/{2,}/g, '/')}${queryPart}`;
  }
  next();
});

// Serves public assets and uploaded files stored in public/uploads
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'public/uploads')));

app.get('/upload-video', (req, res) => {
  res.sendFile(path.join(__dirname, 'public/upload-video.html'));
});

app.use('/api', apiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
