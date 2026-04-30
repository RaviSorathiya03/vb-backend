exports.controller = async (req, res, next) => {

  res.status(200).json(req.user.permissions);
};
