import "server-only";
import type { Model } from "mongoose";
import { ActivityLog } from "@/models/ActivityLog";
import { Admin } from "@/models/Admin";
import { AdminNotification } from "@/models/AdminNotification";
import { AiWidget } from "@/models/AiWidget";
import { ApiKey } from "@/models/ApiKey";
import { Blog } from "@/models/Blog";
import { Brand } from "@/models/Brand";
import { Campaign } from "@/models/Campaign";
import { CampaignRun } from "@/models/CampaignRun";
import { Cart } from "@/models/Cart";
import { Category } from "@/models/Category";
import { Counter } from "@/models/Counter";
import { Coupon } from "@/models/Coupon";
import { CronState } from "@/models/CronState";
import { Currency } from "@/models/Currency";
import { Customer } from "@/models/Customer";
import { CustomerSession } from "@/models/CustomerSession";
import { CustomField } from "@/models/CustomField";
import { DataSyncLog } from "@/models/DataSyncLog";
import { Faq } from "@/models/Faq";
import { File as FileModel } from "@/models/File";
import { Form } from "@/models/Form";
import { FormSubmission } from "@/models/FormSubmission";
import { Inquiry } from "@/models/Inquiry";
import { Inventory } from "@/models/Inventory";
import { InventoryLog } from "@/models/InventoryLog";
import { Job } from "@/models/Job";
import { Language } from "@/models/Language";
import { LoginLog } from "@/models/LoginLog";
import { MailLog } from "@/models/MailLog";
import { MailTemplate } from "@/models/MailTemplate";
import { MobileAppBuild } from "@/models/MobileAppBuild";
import { MobileAppPage } from "@/models/MobileAppPage";
import { ModuleDef } from "@/models/ModuleDef";
import { ModuleRecord } from "@/models/ModuleRecord";
import { Navigation } from "@/models/Navigation";
import { NotFoundHit } from "@/models/NotFoundHit";
import { Order } from "@/models/Order";
import { Page } from "@/models/Page";
import { PageView } from "@/models/PageView";
import { Product } from "@/models/Product";
import { ProductImport, ProductImportChunk } from "@/models/ProductImport";
import { ProductVariant } from "@/models/ProductVariant";
import { Region } from "@/models/Region";
import { RequestLog } from "@/models/RequestLog";
import { Review } from "@/models/Review";
import { Revision } from "@/models/Revision";
import { Role } from "@/models/Role";
import { Session } from "@/models/Session";
import { Setting } from "@/models/Setting";
import { SharedSection } from "@/models/SharedSection";
import { Slider } from "@/models/Slider";
import { Status } from "@/models/Status";
import { StockTransfer } from "@/models/StockTransfer";
import { SupportTicket } from "@/models/SupportTicket";
import { Tag } from "@/models/Tag";
import { Unit } from "@/models/Unit";
import { Unsubscribe } from "@/models/Unsubscribe";
import { WalletEntry } from "@/models/WalletEntry";
import { Warehouse } from "@/models/Warehouse";
import { Wishlist } from "@/models/Wishlist";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- heterogeneous Mongoose model registry
export const SCOPED_MODELS: Array<Model<any>> = [
  ActivityLog,
  Admin,
  AdminNotification,
  AiWidget,
  ApiKey,
  Blog,
  Brand,
  Campaign,
  CampaignRun,
  Cart,
  Category,
  Counter,
  Coupon,
  CronState,
  Currency,
  Customer,
  CustomerSession,
  CustomField,
  DataSyncLog,
  Faq,
  FileModel,
  Form,
  FormSubmission,
  Inquiry,
  Inventory,
  InventoryLog,
  Job,
  Language,
  LoginLog,
  MailLog,
  MailTemplate,
  MobileAppBuild,
  MobileAppPage,
  ModuleDef,
  ModuleRecord,
  Navigation,
  NotFoundHit,
  Order,
  Page,
  PageView,
  Product,
  ProductImport,
  ProductImportChunk,
  ProductVariant,
  Region,
  RequestLog,
  Review,
  Revision,
  Role,
  Session,
  Setting,
  SharedSection,
  Slider,
  Status,
  StockTransfer,
  SupportTicket,
  Tag,
  Unit,
  Unsubscribe,
  WalletEntry,
  Warehouse,
  Wishlist,
];
