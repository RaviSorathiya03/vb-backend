const express = require("express");
const { validate } = require("@/utils/validationHelper");
const { privateRoute, isRootUser } = require("@/middleware/auth");
const withDatabase = require("@/utils/withDatabase");

const upload = require("@/middleware/multer/fileUpload");
const getParty = require("@/components/party/getParty");
const updateParty = require("@/components/party/updateParty");
const sendFile = require("@/components/party/sendFile");
const sendMessage = require("@/components/party/sendMessage");
const listPartyTransactions = require("@/components/party/account/listPartyTransactions");
const deleteParty = require("@/components/party/deleteParty");
const listPartyTransactionsForExcelOrPdf = require("@/components/party/account/listPartyTranscationForExelOrPdf");
const categoryWiseProfit = require("@/components/party/analysis/categoryWiseProfit");
const updateAppAllow = require("@/components/party/updateAppAllow");

const router = express.Router();

router
  .route("/:party_id")
  .get(validate(getParty.validationSchema), privateRoute, getParty.controller)
  .put(
    validate(updateParty.validationSchema),
    privateRoute,
    updateParty.controller
  )
  .delete(
    validate(deleteParty.validationSchema),
    privateRoute,
    isRootUser,
    withDatabase(deleteParty.controller)
  );

router
  .route("/:party_id/send-file")
  .post(
    privateRoute,
    upload.single("file"),
    validate(sendFile.validationSchema),
    sendFile.controller
  );

router
  .route("/:party_id/send-message")
  .post(
    privateRoute,
    validate(sendMessage.validationSchema),
    sendMessage.controller
  );

router
  .route("/:party_id/transactions")
  .get(
    validate(listPartyTransactions.validationSchema),
    privateRoute,
    listPartyTransactions.controller
  );

router
  .route("/:party_id/transactions-data-for-excel-or-pdf")
  .get(
    validate(listPartyTransactionsForExcelOrPdf.validationSchema),
    privateRoute,
    listPartyTransactionsForExcelOrPdf.controller
  );

router
  .route("/:party_id/category-wise-profit")
  .get(
    validate(categoryWiseProfit.validationSchema),
    privateRoute,
    categoryWiseProfit.controller
  );

router
  .route("/:party_id/app-allow")
  .patch(
    validate(updateAppAllow.validationSchema),
    privateRoute,
    updateAppAllow.controller
  );

module.exports = router;
