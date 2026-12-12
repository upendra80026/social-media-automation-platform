import { Badge } from "@/components/ui/badge";
import {
  CheckCircle2,
  Clock,
  Edit3,
  FileText,
  Loader2,
  Send,
  ShieldAlert,
  XCircle,
  FlaskConical
} from "lucide-react";

export function PostStatusBadge({ status }: { status: string }) {
  switch (status) {
    case "APPROVED":
      return (
        <Badge variant="success">
          <CheckCircle2 className="h-3 w-3" />
          Approved
        </Badge>
      );
    case "PENDING_APPROVAL":
      return (
        <Badge variant="warning">
          <Clock className="h-3 w-3" />
          Pending Approval
        </Badge>
      );
    case "REJECTED":
      return (
        <Badge variant="destructive">
          <XCircle className="h-3 w-3" />
          Rejected
        </Badge>
      );
    case "EDITED":
      return (
        <Badge variant="info">
          <Edit3 className="h-3 w-3" />
          Edited (Re-approval Needed)
        </Badge>
      );
    default:
      return (
        <Badge variant="secondary">
          <FileText className="h-3 w-3" />
          Draft
        </Badge>
      );
  }
}

export function PublishStatusBadge({ status }: { status: string }) {
  switch (status) {
    case "PUBLISHED":
      return (
        <Badge variant="success">
          <Send className="h-3 w-3" />
          Published
        </Badge>
      );
    case "SCHEDULED":
      return (
        <Badge variant="info">
          <Clock className="h-3 w-3" />
          Scheduled
        </Badge>
      );
    case "QUEUED":
      return (
        <Badge variant="warning">
          <Clock className="h-3 w-3" />
          Queued
        </Badge>
      );
    case "PROCESSING":
      return (
        <Badge variant="info">
          <Loader2 className="h-3 w-3 animate-spin" />
          Processing
        </Badge>
      );
    case "FAILED":
      return (
        <Badge variant="destructive">
          <ShieldAlert className="h-3 w-3" />
          Failed
        </Badge>
      );
    case "CANCELLED":
      return <Badge variant="outline">Cancelled</Badge>;
    default:
      return <Badge variant="outline">Not Queued</Badge>;
  }
}

export function PlatformBadge({ platform }: { platform: string }) {
  if (platform === "INSTAGRAM") {
    return (
      <Badge className="border-pink-500/30 bg-pink-500/15 text-pink-700 dark:text-pink-300" variant="outline">
        Instagram
      </Badge>
    );
  }
  return (
    <Badge className="border-blue-500/30 bg-blue-500/15 text-blue-700 dark:text-blue-300" variant="outline">
      Facebook
    </Badge>
  );
}

export function ProviderBadge({ provider }: { provider: string }) {
  if (provider === "META") {
    return <Badge variant="info">Meta Graph API</Badge>;
  }
  return (
    <Badge variant="warning" title="Simulated Mock Publishing Provider — does not post externally">
      <FlaskConical className="h-3 w-3" />
      Mock Provider (Simulated)
    </Badge>
  );
}
