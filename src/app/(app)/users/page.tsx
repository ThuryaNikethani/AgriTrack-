import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { DeleteButton } from "@/components/form-helpers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { getT } from "@/i18n/server";
import { changeRole, deleteUser, toggleActive } from "./actions";
import { CreateUserForm, ResetCodeButton, ResetPasswordForm } from "./user-forms";
import { EditUserButton } from "./edit-user";
import { RequestDecision } from "./request-decision";
import { UserX } from "lucide-react";

export async function generateMetadata() {
  return { title: (await getT()).users.shortTitle };
}

export default async function UsersPage() {
  const admin = await requireAdmin();
  const t = await getT();
  const u = t.users;
  const [users, requests] = await Promise.all([
    prisma.user.findMany({
      orderBy: [{ role: "asc" }, { name: "asc" }],
      select: { id: true, name: true, username: true, email: true, role: true, active: true, createdAt: true },
    }),
    prisma.accountRequest.findMany({ where: { status: "PENDING" }, orderBy: { createdAt: "asc" } }),
  ]);
  const r = t.requests;

  return (
    <>
      <PageHeader title={u.title} description={u.description} />

      {requests.length > 0 && (
        <Card id="requests" className="mb-6 scroll-mt-24 border-l-4 border-l-gold-400">
          <CardHeader>
            <CardTitle icon={UserX}>
              {r.adminTitle} ({requests.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-gray-600">{r.adminIntro}</p>
            {requests.map((q) => (
              <div key={q.id} className="rounded-xl border border-gray-200 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-gray-900">{q.userName}</span>
                  <Badge variant={q.type === "DELETE" ? "danger" : "warning"}>{r.types[q.type]}</Badge>
                  <span className="text-xs text-gray-500">
                    {r.cols.date}: {t.fmt.dateTime(q.createdAt)}
                  </span>
                </div>
                <p className="my-3 whitespace-pre-line rounded-lg bg-gray-50 p-3 text-sm text-gray-700">
                  <span className="font-medium text-gray-500">{r.reason}: </span>
                  {q.reason}
                </p>
                <RequestDecision id={q.id} name={q.userName} type={q.type} />
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>{u.accounts}</CardTitle>
          </CardHeader>
          <Table>
            <THead>
              <tr>
                <TH>{u.cols.name}</TH>
                <TH>{u.cols.username}</TH>
                <TH>{u.cols.role}</TH>
                <TH>{u.cols.status}</TH>
                <TH>{u.cols.created}</TH>
                <TH className="text-right">{u.cols.actions}</TH>
              </tr>
            </THead>
            <TBody>
              {users.map((row) => {
                const self = row.id === admin.id;
                return (
                  <TR key={row.id} className={row.active ? "" : "opacity-60"}>
                    <TD className="font-medium">
                      {row.name}
                      {self && <span className="ml-1 text-xs text-gray-500">({t.common.words.you})</span>}
                    </TD>
                    <TD>
                      <span className="font-mono text-[13px]">{row.username}</span>
                      {row.email && <span className="block text-xs text-gray-500">{row.email}</span>}
                    </TD>
                    <TD>
                      <Badge variant={row.role === "ADMIN" ? "info" : "default"}>{t.common.roles[row.role]}</Badge>
                    </TD>
                    <TD>
                      <Badge variant={row.active ? "success" : "danger"}>{row.active ? u.active : u.disabled}</Badge>
                    </TD>
                    <TD>{t.fmt.date(row.createdAt)}</TD>
                    <TD>
                      <div className="flex flex-wrap items-start justify-end gap-1">
                        <EditUserButton user={{ id: row.id, name: row.name, username: row.username, email: row.email }} />
                        {!self && <ResetCodeButton userId={row.id} name={row.name} />}
                        <ResetPasswordForm userId={row.id} />
                        {!self && (
                          <>
                            <form action={changeRole}>
                              <input type="hidden" name="id" value={row.id} />
                              <input type="hidden" name="role" value={row.role === "ADMIN" ? "STAFF" : "ADMIN"} />
                              <Button variant="ghost" size="sm" type="submit">
                                {row.role === "ADMIN" ? u.makeStaff : u.makeAdmin}
                              </Button>
                            </form>
                            <form action={toggleActive}>
                              <input type="hidden" name="id" value={row.id} />
                              <Button variant="ghost" size="sm" type="submit">
                                {row.active ? u.disable : u.enable}
                              </Button>
                            </form>
                            <DeleteButton action={deleteUser} id={row.id} confirmText={u.deleteConfirm(row.name)} />
                          </>
                        )}
                      </div>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>{u.newAccount}</CardTitle>
          </CardHeader>
          <CardContent>
            <CreateUserForm />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
