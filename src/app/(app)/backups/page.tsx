import { Download, HardDriveDownload, History, ShieldCheck } from "lucide-react";
import { requireAdmin } from "@/lib/session";
import { BACKUPS_KEPT } from "@/lib/backup";
import { isCloudinaryConfigured, listBackupFiles, type BackupFileInfo } from "@/lib/cloudinary";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyRow, TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { getT } from "@/i18n/server";
import { BackupNowButton } from "./backup-now";

export async function generateMetadata() {
  return { title: (await getT()).backups.title };
}

function size(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export default async function BackupsPage() {
  await requireAdmin();
  const t = await getT();
  const b = t.backups;
  const cloud = isCloudinaryConfigured();
  let saved: BackupFileInfo[] = [];
  let listError = false;
  if (cloud) {
    try {
      saved = await listBackupFiles();
    } catch (error) {
      console.error("Could not list backups", error);
      listError = true;
    }
  }

  return (
    <>
      <PageHeader title={b.title} description={b.description} />

      <div className="grid gap-6 lg:grid-cols-[1fr_1.5fr]">
        <div className="grid h-fit gap-6">
          <Card>
            <CardHeader>
              <CardTitle icon={ShieldCheck}>{b.howTitle}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-gray-700">
              {b.how(BACKUPS_KEPT).map((line) => (
                <p key={line}>{line}</p>
              ))}
              {cloud ? <BackupNowButton /> : <p className="rounded-xl bg-gold-50 p-3 text-gold-700">{b.noCloud}</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle icon={HardDriveDownload}>{b.downloadTitle}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-gray-700">
              <p>{b.downloadText}</p>
              <a href="/api/backups/download" className={buttonVariants({ variant: "outline" })}>
                <Download /> {b.downloadNow}
              </a>
            </CardContent>
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle icon={History}>{b.savedTitle}</CardTitle>
          </CardHeader>
          <Table>
            <THead>
              <tr>
                <TH>{b.cols.date}</TH>
                <TH className="text-right">{b.cols.size}</TH>
                <TH />
              </tr>
            </THead>
            <TBody>
              {saved.length === 0 && <EmptyRow colSpan={3} message={listError ? b.listFailed : b.none} />}
              {saved.map((f) => (
                <TR key={f.publicId}>
                  <TD>{t.fmt.dateTime(f.createdAt)}</TD>
                  <TD className="text-right">{size(f.bytes)}</TD>
                  <TD className="text-right">
                    <a
                      href={`/api/backups/download?id=${encodeURIComponent(f.publicId)}`}
                      className="inline-flex items-center gap-1.5 font-semibold text-green-700 hover:text-green-900"
                    >
                      <Download className="h-4 w-4" /> {b.download}
                    </a>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      </div>
    </>
  );
}
