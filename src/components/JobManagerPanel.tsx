import React, { useState, useEffect } from 'react';
import { Job } from '../types.ts';
import { jobService } from '../services/jobService.ts';
import { EditIcon, TrashIcon } from './icons.tsx';

interface JobManagerPanelProps {
  companyId: string;
  onDataChange: () => void;
}

const emptyJob: Omit<Job, 'id' | 'postedDate'> = {
  title: '',
  description: '',
  employmentType: 'Full-time',
  salaryRange: '',
  experienceLevel: 'Entry',
  location: '',
  slug: '',
};

export const JobManagerPanel: React.FC<JobManagerPanelProps> = ({ companyId, onDataChange }) => {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [editingJob, setEditingJob] = useState<Omit<Job, 'id' | 'postedDate'> & { id?: string }>(emptyJob);
  const [isFormVisible, setIsFormVisible] = useState(false);

  useEffect(() => {
    if (companyId) {
      setJobs(jobService.getJobsByCompany(companyId));
    }
  }, [companyId]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setEditingJob(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const saved = editingJob.id
      ? await jobService.updateJob(companyId, editingJob.id, editingJob)
      : await jobService.addJob(companyId, editingJob);
    if (!saved) return;
    onDataChange();
    setJobs(jobService.getJobsByCompany(companyId));
    setEditingJob(emptyJob);
    setIsFormVisible(false);
  };
  
  const handleEdit = (job: Job) => {
    // Explicitly create an object with the fields used in the form
    const jobToEdit = {
        id: job.id,
        title: job.title,
        description: job.description,
        employmentType: job.employmentType,
        salaryRange: job.salaryRange,
        experienceLevel: job.experienceLevel,
        location: job.location,
        slug: job.slug,
    };
    setEditingJob(jobToEdit);
    setIsFormVisible(true);
  };
  
  const handleDelete = async (jobId: string) => {
    if (window.confirm('Are you sure you want to delete this job posting?')) {
        if (!(await jobService.removeJob(companyId, jobId))) return;
        onDataChange();
        setJobs(jobService.getJobsByCompany(companyId));
    }
  };

  const startAddNew = () => {
    setEditingJob(emptyJob);
    setIsFormVisible(true);
  }

  return (
    <div>
        <h3 className="text-xl font-semibold text-white border-b border-gray-700 pb-2 mb-3">Manage Job Listings</h3>
        {/* Job List */}
        <div className="space-y-3 mb-6">
        {jobs.map(job => (
            <div key={job.id} className="bg-gray-800 p-3 rounded-lg flex justify-between items-center">
            <div>
                <p className="font-semibold text-white">{job.title}</p>
                <p className="text-sm text-gray-400">{job.location} - {job.employmentType}</p>
            </div>
            <div className="flex space-x-3">
                <button onClick={() => handleEdit(job)} className="text-blue-400 hover:text-blue-300"><EditIcon className="w-5 h-5" /></button>
                <button onClick={() => handleDelete(job.id)} className="text-red-400 hover:text-red-300"><TrashIcon className="w-5 h-5" /></button>
            </div>
            </div>
        ))}
        {jobs.length === 0 && !isFormVisible && <p className="text-center text-gray-400 py-4">No jobs listed yet.</p>}
        </div>

        {!isFormVisible && (
        <button onClick={startAddNew} className="w-full bg-green-600 text-white font-bold py-2 px-4 rounded-md hover:bg-green-500 transition-colors">Add New Job</button>
        )}

        {/* Add/Edit Form */}
        {isFormVisible && (
        <form onSubmit={handleSubmit} className="bg-gray-800 p-4 rounded-lg space-y-4">
            <h3 className="text-lg font-semibold text-white">{editingJob.id ? 'Edit Job' : 'Add New Job'}</h3>
            <input name="title" value={editingJob.title} onChange={handleInputChange} placeholder="Job Title" required className="w-full bg-gray-900 p-2 rounded-md border border-gray-700"/>
            <textarea name="description" value={editingJob.description} onChange={handleInputChange} placeholder="Job Description" required className="w-full bg-gray-900 p-2 rounded-md border border-gray-700 h-24"/>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input name="location" value={editingJob.location} onChange={handleInputChange} placeholder="Location (e.g., Dallas, TX)" required className="bg-gray-900 p-2 rounded-md border border-gray-700"/>
            <input name="salaryRange" value={editingJob.salaryRange} onChange={handleInputChange} placeholder="Salary Range" required className="bg-gray-900 p-2 rounded-md border border-gray-700"/>
            <select name="employmentType" value={editingJob.employmentType} onChange={handleInputChange} className="bg-gray-900 p-2 rounded-md border border-gray-700">
                <option>Full-time</option><option>Part-time</option><option>Contract</option>
            </select>
            <select name="experienceLevel" value={editingJob.experienceLevel} onChange={handleInputChange} className="bg-gray-900 p-2 rounded-md border border-gray-700">
                <option>Entry</option><option>Mid</option><option>Senior</option>
            </select>
            </div>
            <div className="flex justify-end space-x-3">
                <button type="button" onClick={() => setIsFormVisible(false)} className="bg-gray-600 py-2 px-4 rounded-md">Cancel</button>
                <button type="submit" className="bg-brand-accent text-black font-bold py-2 px-4 rounded-md">{editingJob.id ? 'Save Changes' : 'Add Job'}</button>
            </div>
        </form>
        )}
    </div>
  );
};
