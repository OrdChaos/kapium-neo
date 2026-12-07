import { ChevronDown } from 'lucide-react';

export default function ReportPrivacy() {
  return (
    <details id="report-privacy" className="border-border bg-muted/30 group rounded-lg border">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium">
        <span>《个人信息处理说明》</span>
        <ChevronDown
          className="report-chevron text-muted-foreground size-4 shrink-0 transition-transform duration-200"
          aria-hidden="true"
        />
      </summary>
      <div className="border-border text-muted-foreground space-y-4 border-t px-4 py-4 text-sm leading-6">
        <p>本表单由本站用于处理评论举报。</p>

        <section className="space-y-2">
          <h3 className="text-foreground font-semibold">一、收集的信息</h3>
          <ol className="list-decimal space-y-1 pl-5">
            <li>举报类型；</li>
            <li>评论所在页面 URL；</li>
            <li>被举报评论内容或评论定位信息；</li>
            <li>举报人身份类型；</li>
            <li>举报说明；</li>
            <li>证明材料链接；</li>
            <li>联系邮箱（如填写）；</li>
            <li>提交时的 IP 地址、User-Agent 和提交时间；</li>
            <li>举报提交编号；</li>
            <li>人机验证结果（用于确认提交者为真人，不用于广告追踪）。</li>
          </ol>
        </section>

        <section className="space-y-2">
          <h3 className="text-foreground font-semibold">二、使用目的</h3>
          <p>上述信息仅用于：</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>核验举报内容；</li>
            <li>定位和处理评论；</li>
            <li>与举报人沟通补充材料；</li>
            <li>处理申诉和反通知；</li>
            <li>生成举报编号并向举报人反馈处理结果；</li>
            <li>安全审计、防刷和滥用防范。</li>
          </ol>
        </section>

        <section className="space-y-2">
          <h3 className="text-foreground font-semibold">三、保存期限</h3>
          <p>
            举报记录原则上保存 180
            天。法律法规另有要求，或举报仍在处理、申诉、争议解决过程中的，保存期限相应延长。
          </p>
        </section>

        <section className="space-y-2">
          <h3 className="text-foreground font-semibold">四、共享与委托处理</h3>
          <p>
            举报信息不会公开，也不会出售。举报数据存储于本站自建的 rform
            表单服务（statistics.ordchaos.com），仅限有处理权限的人员访问；邮件通知由邮件服务商发送。
          </p>
          <p>除以下情况外，不向第三方提供：</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>为处理举报所必需的邮件服务商；</li>
            <li>法律法规要求或有权机关依法要求；</li>
            <li>为保护本站、用户或公众的合法权益所必需。</li>
          </ol>
        </section>

        <section className="space-y-2">
          <h3 className="text-foreground font-semibold">五、权利</h3>
          <p>
            你可以通过{' '}
            <a
              className="text-primary underline-offset-4 hover:underline"
              href="mailto:orderchaos@ordchaos.com"
            >
              orderchaos@ordchaos.com
            </a>{' '}
            联系，申请查询、更正或删除与本举报相关的个人信息。法律法规要求保留或处理中的信息除外。
          </p>
        </section>

        <section className="space-y-2">
          <h3 className="text-foreground font-semibold">六、安全</h3>
          <p>
            举报信息仅限有处理权限的人员访问。公开表单使用 Cap
            验证、限流和访问控制减少滥用；提交与查询均通过 HTTPS 传输。
          </p>
        </section>

        <section className="space-y-2">
          <h3 className="text-foreground font-semibold">七、人机验证</h3>
          <p>
            本表单使用本站自建的 Cap
            进行人机验证，用于区分真实用户与自动化提交，不接入第三方广告或追踪服务。验证令牌仅用于本次提交校验，不用于广告画像。
          </p>
        </section>
      </div>
    </details>
  );
}
