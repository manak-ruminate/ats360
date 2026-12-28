const PERMISSION_FIELDS = [
  'candidate_add',
  'candidate_view',
  'candidate_edit',
  'candidate_master_deploy_checkbox',
  'interview_view',
  'interview_edit',
  'interview_add',
  'interview_delete',
  'assign_cannndidate_interview',
  'interview_update_status',
  'company_view',
  'company_edit',
  'company_add',
  'company_delete',
  'agents_view',
  'agents_edit',
  'agents_add',
  'agents_delete',
];

module.exports = (sequelize, DataTypes) => {
  const columns = {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    user_id: { type: DataTypes.INTEGER, allowNull: false, unique: true },
    created_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
    update_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
  };

  PERMISSION_FIELDS.forEach(field => {
    columns[field] = { type: DataTypes.TINYINT(1), allowNull: false, defaultValue: 0 };
  });

  const Permission = sequelize.define(
    'Permission',
    columns,
    {
      tableName: 'permissions',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      paranoid: true,
      deletedAt: 'deleted_at',
      indexes: [
        { unique: true, name: 'uq_permissions_user_id', fields: ['user_id'] },
        { name: 'idx_permissions_user_delete', fields: ['user_id', 'deleted_at'] },
      ],
    },
  );

  Permission.PERMISSION_FIELDS = PERMISSION_FIELDS;

  Permission.associate = models => {
    Permission.belongsTo(models.User, { foreignKey: 'user_id', as: 'user', onDelete: 'CASCADE' });
  };

  return Permission;
};
