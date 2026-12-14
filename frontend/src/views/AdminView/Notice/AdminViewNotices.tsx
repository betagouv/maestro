import { type FunctionComponent, useContext } from 'react';
import { assert, type Equals } from 'tsafe';
import { ApiClientContext } from '../../../services/apiClient';
import { AdminViewDashboardNotice } from './AdminViewDashboardNotice';
import { AdminViewRootNotice } from './AdminViewRootNotice';

type Props = Record<never, never>;
export const AdminViewNotices: FunctionComponent<Props> = ({ ..._rest }) => {
  assert<Equals<keyof typeof _rest, never>>();

  const { useGetNoticeQuery } = useContext(ApiClientContext);

  const { data: rootNotice } = useGetNoticeQuery({ type: 'root' });
  const { data: dashboardNotice } = useGetNoticeQuery({ type: 'dashboard' });

  return (
    <>
      {rootNotice && <AdminViewRootNotice notice={rootNotice} />}
      {dashboardNotice && <AdminViewDashboardNotice notice={dashboardNotice} />}
    </>
  );
};
