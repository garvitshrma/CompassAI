import django.db.models.deletion
from django.db import migrations, models

import navigator.models


def give_each_workspace_its_own_token(apps, schema_editor):
    # AddField evaluates a callable default once, so every existing row would
    # share one token. Give each its own.
    Workspace = apps.get_model("navigator", "Workspace")
    for workspace in Workspace.objects.all():
        workspace.verification_token = navigator.models.new_verification_token()
        workspace.save(update_fields=["verification_token"])


class Migration(migrations.Migration):

    dependencies = [
        ("navigator", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="workspace",
            name="verification_token",
            field=models.CharField(default=navigator.models.new_verification_token, max_length=64),
        ),
        migrations.RunPython(give_each_workspace_its_own_token, migrations.RunPython.noop),
        migrations.AddField(
            model_name="workspace",
            name="verified_domain",
            field=models.CharField(blank=True, max_length=253),
        ),
        migrations.AddField(
            model_name="workspace",
            name="verification_method",
            field=models.CharField(blank=True, max_length=10),
        ),
        migrations.AddField(
            model_name="workspace",
            name="verified_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="workspace",
            name="last_seen_origin",
            field=models.CharField(blank=True, max_length=300),
        ),
        migrations.AddField(
            model_name="workspace",
            name="last_seen_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.CreateModel(
            name="VisitorQuestion",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("question", models.CharField(max_length=500)),
                ("found", models.BooleanField()),
                ("preview", models.BooleanField(default=False)),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("workspace", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE,
                                                related_name="questions", to="navigator.workspace")),
            ],
            options={"ordering": ["-created_at"]},
        ),
    ]
